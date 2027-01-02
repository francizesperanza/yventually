import { Download, ImagePlus, MapPin, Star, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'

import ErrorMarquee from '../../ErrorMarquee'
import {
  createPlanningEvent,
  deletePlanningEvent,
  getPalDisplayName,
  isPlanningEventComplete,
  loadPlanningEventDeletionPicturePaths,
  loadPlanningEventReviews,
  savePlanningEventReview,
  updatePlanningEvent,
} from '../../groupApi'
import LoadingSkeleton from '../LoadingSkeleton'
import { queryKeys } from '../../queryClient'
import type {
  EventResponse,
  PlanningEvent,
  PlanningEventColor,
  PlanningEventInput,
  PlanningEventReview,
  PlanningGroup,
} from '../../groupApi'

type PlanningEventDialogProps = {
  mode: 'create' | 'edit' | 'details'
  group: PlanningGroup
  userId: string
  selectedDate: string
  event?: PlanningEvent
  onClose: () => void
  onSaved: () => Promise<void>
  onDeleteWarning: (warning: string) => void
  onRespond: (eventId: string, response: EventResponse) => Promise<void>
}

const eventColors: { value: PlanningEventColor; label: string; color: string }[] = [
  { value: 'yellow', label: 'Yellow', color: 'var(--primary-yellow)' },
  { value: 'orange', label: 'Orange', color: 'var(--orange)' },
  { value: 'red', label: 'Red', color: 'var(--red)' },
  { value: 'green', label: 'Green', color: 'var(--green)' },
  { value: 'blue', label: 'Blue', color: 'var(--blue)' },
  { value: 'purple', label: 'Purple', color: 'var(--purple)' },
]
const eventDetailColors: Record<PlanningEventColor, { backgroundColor: string; color: string }> = {
  yellow: { backgroundColor: 'var(--primary-yellow)', color: 'var(--light-yellow)' },
  orange: { backgroundColor: 'var(--orange)', color: 'var(--light-orange)' },
  red: { backgroundColor: 'var(--red)', color: 'var(--light-red)' },
  green: { backgroundColor: 'var(--green)', color: 'var(--light-green)' },
  blue: { backgroundColor: 'var(--blue)', color: 'var(--light-blue)' },
  purple: { backgroundColor: 'var(--purple)', color: 'var(--light-purple)' },
}

function formatEventDate(date: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'full',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`))
}

function getInputFiles(input: HTMLInputElement) {
  const files = Array.from(input.files ?? [])
  input.value = ''
  return files
}

function getTouchDistance(
  first: { clientX: number; clientY: number } | undefined,
  second: { clientX: number; clientY: number } | undefined,
) {
  if (!first || !second) return null
  return Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY)
}

function usePicturePreviewUrls() {
  const [previewUrls, setPreviewUrls] = useState<string[]>([])
  const currentPreviewUrls = useRef<string[]>([])

  useEffect(() => () => {
    currentPreviewUrls.current.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  const replacePreviewUrls = (files: File[]) => {
    currentPreviewUrls.current.forEach((url) => URL.revokeObjectURL(url))
    const urls = files.map((file) => URL.createObjectURL(file))
    currentPreviewUrls.current = urls
    setPreviewUrls(urls)
  }

  return { previewUrls, replacePreviewUrls }
}

function PicturePreviews({ files, previewUrls }: { files: File[]; previewUrls: string[] }) {
  if (files.length === 0) return null

  return (
    <div className="grid grid-cols-3 gap-2 border-2 border-dashed border-[var(--primary-black)] p-2">
      {files.map((file, index) => previewUrls[index] && (
        <PictureViewer
          key={`${file.name}-${file.size}-${index}`}
          src={previewUrls[index]}
          alt={file.name}
          fileName={file.name}
          imageClassName="aspect-square w-full border-2 border-[var(--primary-black)] object-cover"
        />
      ))}
    </div>
  )
}

function UnavailablePicture({ label }: { label: string }) {
  return (
    <div
      role="img"
      aria-label={label}
      className="grid aspect-square w-full place-items-center border-2 border-[var(--primary-black)] bg-[var(--light-gray)] p-2 text-center font-momo text-xs"
    >
      Picture unavailable
    </div>
  )
}

function PictureViewer({
  src,
  alt,
  fileName,
  imageClassName,
}: {
  src: string
  alt: string
  fileName: string
  imageClassName: string
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [isDownloading, setIsDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState('')
  const [imageNaturalSize, setImageNaturalSize] = useState<{ width: number; height: number } | null>(null)
  const [availableImageSize, setAvailableImageSize] = useState({ width: 0, height: 0 })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const pinchStartRef = useRef<{ distance: number; zoom: number } | null>(null)

  useEffect(() => {
    if (!isOpen) return

    const updateAvailableImageSize = () => {
      setAvailableImageSize({
        width: Math.max(0, Math.min(window.innerWidth * 0.88, window.innerWidth * 0.95 - 32)),
        height: window.innerHeight * 0.7,
      })
    }
    const trigger = triggerRef.current
    closeRef.current?.focus()
    updateAvailableImageSize()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', updateAvailableImageSize)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', updateAvailableImageSize)
      trigger?.focus()
    }
  }, [isOpen])

  const imageFitScale = imageNaturalSize && availableImageSize.width > 0 && availableImageSize.height > 0
    ? Math.min(
      1,
      availableImageSize.width / imageNaturalSize.width,
      availableImageSize.height / imageNaturalSize.height,
    )
    : null
  const displayedImageSize = imageNaturalSize && imageFitScale !== null
    ? {
      width: imageNaturalSize.width * imageFitScale * zoom,
      height: imageNaturalSize.height * imageFitScale * zoom,
    }
    : null
  const fittedImageSize = imageNaturalSize && imageFitScale !== null
    ? {
      width: imageNaturalSize.width * imageFitScale,
      height: imageNaturalSize.height * imageFitScale,
    }
    : null

  const handleDownload = async () => {
    setDownloadError('')
    setIsDownloading(true)
    try {
      const response = await fetch(src)
      if (!response.ok) throw new Error(`Picture download failed (${response.status}).`)

      const downloadUrl = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = downloadUrl
      link.download = fileName
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
    } catch {
      setDownloadError('Unable to download this picture. Please try again.')
    } finally {
      setIsDownloading(false)
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`View ${alt}`}
        onClick={() => {
          setZoom(1)
          setDownloadError('')
          setIsOpen(true)
        }}
        className="block w-full cursor-zoom-in p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary-black)]"
      >
        <img src={src} alt={alt} className={imageClassName} />
      </button>
      {isOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="app-picture-viewer-overlay fixed inset-0 z-[60] flex items-center justify-center bg-black/85"
          onTouchStart={(touchEvent) => touchEvent.stopPropagation()}
          onTouchMove={(touchEvent) => touchEvent.stopPropagation()}
          onTouchEnd={(touchEvent) => touchEvent.stopPropagation()}
          onTouchCancel={(touchEvent) => touchEvent.stopPropagation()}
          onClick={(event) => {
            if (event.target === event.currentTarget) setIsOpen(false)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`Picture viewer: ${alt}`}
            className="flex max-h-[95dvh] max-w-[95vw] flex-col gap-3 border-4 border-[var(--primary-black)] bg-[var(--bg)] p-3 shadow-xl"
          >
            <div className="flex w-full items-center justify-center gap-3">
              <div className="flex flex-none items-center gap-1">
                <button
                  type="button"
                  aria-label="Zoom out"
                  title="Zoom out"
                  disabled={zoom <= 1}
                  onClick={() => setZoom((current) => Math.max(1, current - 0.5))}
                  className="grid size-9 place-items-center border-2 border-[var(--primary-black)] disabled:opacity-50"
                >
                  <ZoomOut aria-hidden="true" className="size-5" />
                </button>
                <span className="min-w-12 text-center font-momo text-sm">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  aria-label="Zoom in"
                  title="Zoom in"
                  disabled={zoom >= 3}
                  onClick={() => setZoom((current) => Math.min(3, current + 0.5))}
                  className="grid size-9 place-items-center border-2 border-[var(--primary-black)] disabled:opacity-50"
                >
                  <ZoomIn aria-hidden="true" className="size-5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownload()}
                  disabled={isDownloading}
                  className="flex min-h-9 items-center gap-1 border-2 border-[var(--primary-black)] bg-[var(--primary-yellow)] px-2 font-momo text-sm disabled:opacity-50"
                >
                  <Download aria-hidden="true" className="size-4" />
                  Download
                </button>
                <button
                  ref={closeRef}
                  type="button"
                  aria-label="Close picture viewer"
                  title="Close"
                  onClick={() => setIsOpen(false)}
                  className="grid size-9 place-items-center border-2 border-[var(--primary-black)]"
                >
                  <X aria-hidden="true" className="size-5" />
                </button>
              </div>
            </div>
            <div
              className="picture-viewer__viewport max-h-[70dvh] max-w-[88vw] shrink-0 overflow-auto"
              style={fittedImageSize
                ? {
                  width: fittedImageSize.width,
                  height: fittedImageSize.height,
                }
                : undefined}
              onTouchStart={(touchEvent) => {
                touchEvent.stopPropagation()
                const distance = getTouchDistance(touchEvent.touches[0], touchEvent.touches[1])
                if (distance !== null) pinchStartRef.current = { distance, zoom }
              }}
              onTouchMove={(touchEvent) => {
                touchEvent.stopPropagation()
                const pinchStart = pinchStartRef.current
                const distance = getTouchDistance(touchEvent.touches[0], touchEvent.touches[1])
                if (!pinchStart || distance === null || pinchStart.distance === 0) return

                touchEvent.preventDefault()
                setZoom(Math.round(Math.min(3, Math.max(1, pinchStart.zoom * distance / pinchStart.distance)) * 100) / 100)
              }}
              onTouchEnd={(touchEvent) => {
                touchEvent.stopPropagation()
                if (touchEvent.touches.length < 2) pinchStartRef.current = null
              }}
              onTouchCancel={(touchEvent) => {
                touchEvent.stopPropagation()
                pinchStartRef.current = null
              }}
            >
              <img
                src={src}
                alt={alt}
                onLoad={(event) => {
                  setImageNaturalSize({
                    width: event.currentTarget.naturalWidth,
                    height: event.currentTarget.naturalHeight,
                  })
                }}
                className="mx-auto max-h-[70dvh] max-w-[88vw] object-contain"
                style={displayedImageSize
                  ? {
                    width: displayedImageSize.width,
                    height: displayedImageSize.height,
                    maxWidth: 'none',
                    maxHeight: 'none',
                  }
                  : undefined}
              />
            </div>
            {downloadError && <ErrorMarquee message={downloadError} />}
          </section>
        </div>,
        document.body,
      )}
    </>
  )
}

function PictureUpload({
  id,
  files,
  previewUrls,
  helperText,
  onChange,
}: {
  id: string
  files: File[]
  previewUrls: string[]
  helperText: string
  onChange: (input: HTMLInputElement) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        onChange={(event) => onChange(event.currentTarget)}
        className="peer sr-only"
      />
      <label
        htmlFor={id}
        className="flex cursor-pointer items-center justify-between gap-3 font-instrument text-xl peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--primary-black)]"
      >
        <span>Upload picture</span>
        <span
          aria-hidden="true"
          className="grid size-9 place-items-center border-2 border-[var(--primary-black)] bg-[var(--light-yellow)]"
        >
          <ImagePlus className="size-5" />
        </span>
      </label>
      <p className="font-momo text-xs">{helperText}</p>
      <PicturePreviews files={files} previewUrls={previewUrls} />
    </div>
  )
}

function PlanningEventDialog({
  mode,
  group,
  userId,
  selectedDate,
  event,
  onClose,
  onSaved,
  onDeleteWarning,
  onRespond,
}: PlanningEventDialogProps) {
  const queryClient = useQueryClient()
  const isCreator = event?.created_by === userId
  const eventIsComplete = event ? isPlanningEventComplete(event) : false
  const [activeTab, setActiveTab] = useState<'details' | 'reviews'>('details')
  const [title, setTitle] = useState(event?.title ?? '')
  const [description, setDescription] = useState(event?.description ?? '')
  const [eventDate, setEventDate] = useState(event?.event_date ?? selectedDate)
  const [allDay, setAllDay] = useState(event?.all_day ?? true)
  const [startTime, setStartTime] = useState(event?.start_time?.slice(0, 5) ?? '09:00')
  const [endTime, setEndTime] = useState(event?.end_time?.slice(0, 5) ?? '10:00')
  const timeZone = event?.time_zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const [color, setColor] = useState<PlanningEventColor>(event?.color ?? 'yellow')
  const [location, setLocation] = useState(event?.location ?? '')
  const [pictureFiles, setPictureFiles] = useState<File[]>([])
  const eventPicturePreviews = usePicturePreviewUrls()
  const [retainedPicturePaths, setRetainedPicturePaths] = useState(event?.picture_paths ?? [])
  const [isSaving, setIsSaving] = useState(false)
  const [isDeletingEvent, setIsDeletingEvent] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [error, setError] = useState('')

  const handlePictureSelection = (input: HTMLInputElement) => {
    const files = getInputFiles(input)
    if (files.length + retainedPicturePaths.length > 3) {
      setError('Max number of pictures are being exceeded.')
      return
    }
    if (files.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
      setError('Use JPG, PNG, or WebP pictures.')
      return
    }
    if (files.some((file) => file.size > 5 * 1024 * 1024)) {
      setError('Each picture must be 5 MB or smaller.')
      return
    }

    setError('')
    setPictureFiles(files)
    eventPicturePreviews.replacePreviewUrls(files)
  }

  const handleSaveEvent = async (submitEvent: FormEvent<HTMLFormElement>) => {
    submitEvent.preventDefault()
    setError('')

    if (!allDay && endTime <= startTime) {
      setError('The end time must be after the start time.')
      return
    }

    const input: PlanningEventInput = {
      groupId: group.id,
      title,
      description,
      eventDate,
      allDay,
      startTime: allDay ? null : startTime,
      endTime: allDay ? null : endTime,
      timeZone,
      color,
      location,
      pictureFiles,
    }

    setIsSaving(true)
    try {
      if (mode === 'edit' && event) {
        await updatePlanningEvent(event, input, userId, retainedPicturePaths)
      } else {
        await createPlanningEvent(input, userId)
      }
      await onSaved()
      onClose()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save this event.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleDeleteEvent = async () => {
    if (!event || !isCreator) return

    setDeleteError('')
    onDeleteWarning('')
    setIsDeletingEvent(true)
    try {
      const deletionQueryKey = queryKeys.planningEventDeletion(event.id, userId)
      const picturePaths = await queryClient.fetchQuery({
        queryKey: deletionQueryKey,
        queryFn: () => loadPlanningEventDeletionPicturePaths(event.id, userId),
        staleTime: 0,
      })
      const cleanupWarning = await deletePlanningEvent(event.id, picturePaths)
      queryClient.removeQueries({ queryKey: deletionQueryKey, exact: true })
      await onSaved()
      if (cleanupWarning) onDeleteWarning(cleanupWarning)
      onClose()
    } catch (deleteEventError) {
      setDeleteError(
        deleteEventError instanceof Error ? deleteEventError.message : 'Unable to delete this event.',
      )
    } finally {
      setIsDeletingEvent(false)
    }
  }

  const titleText = mode === 'create'
    ? 'Plan an event'
    : mode === 'edit'
      ? 'Edit event'
      : event?.title ?? 'Event details'

  return (
    <div
      className="app-dialog-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={(clickEvent) => {
        if (clickEvent.target === clickEvent.currentTarget && !isSaving && !isDeletingEvent) onClose()
      }}
    >
      <section
        aria-labelledby="planning-event-dialog-title"
        aria-modal="true"
        className="app-dialog-panel scrollbar-hidden w-full max-w-lg overflow-y-auto border-4 border-[var(--primary-black)] bg-[var(--bg)] shadow-xl"
        role="dialog"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="planning-event-dialog-title" className="font-instrument text-3xl italic">
              {titleText}
            </h2>
            <p className="font-momo text-sm">Plans with {getPalDisplayName(group)}</p>
          </div>
          <div className="flex items-center gap-2">
            {mode === 'edit' && event && isCreator && (
              <button
                type="button"
                onClick={() => void handleDeleteEvent()}
                disabled={isSaving || isDeletingEvent}
                aria-label="Delete event"
                title="Delete event"
                className="grid size-10 place-items-center disabled:opacity-50"
              >
                <Trash2 aria-hidden="true" className="size-5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving || isDeletingEvent}
              aria-label="Close event"
              className="font-momo text-2xl disabled:opacity-50"
            >
              ×
            </button>
          </div>
        </div>
        {deleteError && <ErrorMarquee message={deleteError} />}

        {event && eventIsComplete && (
          <nav aria-label="Event sections" className="mb-4 grid grid-cols-2 gap-2">
            {(['details', 'reviews'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                aria-pressed={activeTab === tab}
                onClick={() => setActiveTab(tab)}
                className={`min-h-11 border-2 border-[var(--primary-black)] font-momo ${activeTab === tab ? 'bg-[var(--primary-yellow)]' : 'bg-transparent'}`}
              >
                {tab === 'details' ? 'Details' : 'Reviews'}
              </button>
            ))}
          </nav>
        )}

        {event && activeTab === 'reviews' && eventIsComplete ? (
          <EventReviews
            key={event.id}
            event={event}
            userId={userId}
          />
        ) : mode === 'details' && event ? (
          <EventDetails
            event={event}
            isCreator={isCreator}
            onRespond={onRespond}
          />
        ) : (
          <form className="flex flex-col gap-4" onSubmit={(formEvent) => void handleSaveEvent(formEvent)}>
            <label className="flex flex-col gap-1 font-instrument text-xl">
              Event title
              <input
                value={title}
                onChange={(inputEvent) => setTitle(inputEvent.target.value)}
                maxLength={100}
                required
                className="min-h-11 border-2 border-[var(--primary-black)] bg-[var(--light-yellow)] px-3 font-momo text-lg"
              />
            </label>

            <label className="flex flex-col gap-1 font-instrument text-xl">
              Event description
              <textarea
                value={description}
                onChange={(inputEvent) => setDescription(inputEvent.target.value)}
                maxLength={2000}
                rows={4}
                className="resize-y border-2 border-[var(--primary-black)] bg-[var(--light-yellow)] p-3 font-momo text-lg"
              />
              <span className="font-momo text-xs">Optional, up to 2,000 characters.</span>
            </label>

            <label className="flex flex-col gap-1 font-instrument text-xl">
              Date
              <input
                type="date"
                value={eventDate}
                onChange={(inputEvent) => setEventDate(inputEvent.target.value)}
                required
                className="min-h-11 border-2 border-[var(--primary-black)] bg-[var(--light-yellow)] px-3 font-momo text-lg"
              />
            </label>

            <label className="flex items-center gap-2 font-instrument text-xl">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(inputEvent) => setAllDay(inputEvent.target.checked)}
                className="size-4 accent-[var(--primary-black)]"
              />
              All day
            </label>

            {!allDay && (
              <>
                <div className="event-time-fields grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 font-instrument text-xl">
                    Starts
                    <input
                      type="time"
                      value={startTime}
                      onChange={(inputEvent) => setStartTime(inputEvent.target.value)}
                      required
                      className="min-h-11 border-2 border-[var(--primary-black)] bg-[var(--light-yellow)] px-2 font-momo text-lg"
                    />
                  </label>
                  <label className="flex flex-col gap-1 font-instrument text-xl">
                    Ends
                    <input
                      type="time"
                      value={endTime}
                      onChange={(inputEvent) => setEndTime(inputEvent.target.value)}
                      required
                      className="min-h-11 border-2 border-[var(--primary-black)] bg-[var(--light-yellow)] px-2 font-momo text-lg"
                    />
                  </label>
                </div>
                <p className="-mt-3 font-momo text-xs">Times use {timeZone}.</p>
              </>
            )}

            <fieldset className="flex flex-col gap-2">
              <legend className="font-instrument text-xl">Calendar color</legend>
              <div className="flex flex-wrap gap-2">
                {eventColors.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-label={option.label}
                    aria-pressed={color === option.value}
                    onClick={() => setColor(option.value)}
                    className={`size-9 border-2 ${color === option.value ? 'border-[var(--primary-black)] ring-2 ring-[var(--primary-black)] ring-offset-2' : 'border-[var(--primary-gray)]'}`}
                    style={{ backgroundColor: option.color }}
                  />
                ))}
              </div>
            </fieldset>

            <label className="flex flex-col gap-1 font-instrument text-xl">
              Location
              <input
                value={location}
                onChange={(inputEvent) => setLocation(inputEvent.target.value)}
                maxLength={200}
                className="min-h-11 border-2 border-[var(--primary-black)] bg-[var(--light-yellow)] px-3 font-momo text-lg"
              />
            </label>

            {event && retainedPicturePaths.length > 0 ? (
              <div className="flex flex-col gap-2">
                <p className="font-momo">Current pictures</p>
                <div className="grid grid-cols-3 gap-2">
                  {event.picture_paths.map((path, index) => (
                    retainedPicturePaths.includes(path) && (
                      <div className="relative" key={path}>
                        {event.picture_urls[index]
                          ? <PictureViewer
                              src={event.picture_urls[index]}
                              alt={`Event picture ${index + 1}`}
                              fileName={path.split('/').pop() || `event-picture-${index + 1}`}
                              imageClassName="aspect-square w-full border-2 border-[var(--primary-black)] object-cover"
                            />
                          : <UnavailablePicture label={`Event picture ${index + 1} unavailable`} />}
                        <button
                          type="button"
                          aria-label={`Remove event picture ${index + 1}`}
                          onClick={() => setRetainedPicturePaths((paths) => paths.filter((current) => current !== path))}
                          className="absolute right-1 top-1 grid size-7 place-items-center border border-[var(--primary-black)] bg-[var(--bg)] font-momo"
                        >
                          ×
                        </button>
                      </div>
                    )
                  ))}
                </div>
              </div>
            ) : null}

            <PictureUpload
              id="planning-event-picture-upload"
              files={pictureFiles}
              previewUrls={eventPicturePreviews.previewUrls}
              onChange={handlePictureSelection}
              helperText="Up to 3 pictures, 5 MB each. JPG, PNG, or WebP. Current pictures are kept unless removed above."
            />

            {error && <ErrorMarquee message={error} />}
            <button
              type="submit"
              disabled={isSaving || isDeletingEvent}
              className="min-h-12 border-2 border-[var(--primary-black)] bg-[var(--primary-yellow)] px-4 font-momo disabled:opacity-60"
            >
              {isSaving ? 'Saving…' : mode === 'create' ? 'Send event invite' : 'Save event'}
            </button>
          </form>
        )}
      </section>
    </div>
  )
}

function EventDetails({
  event,
  isCreator,
  onRespond,
}: {
  event: PlanningEvent
  isCreator: boolean
  onRespond: (eventId: string, response: EventResponse) => Promise<void>
}) {
  const [error, setError] = useState('')
  const [isResponding, setIsResponding] = useState(false)
  const responseLabels: Record<EventResponse, string> = {
    accepted: 'Accept',
    thinking: 'Thinking…',
    declined: 'Decline',
  }

  const handleRespond = async (response: EventResponse) => {
    setError('')
    setIsResponding(true)
    try {
      await onRespond(event.id, response)
    } catch (responseError) {
      setError(responseError instanceof Error ? responseError.message : 'Unable to save your response.')
    } finally {
      setIsResponding(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-1 gap-x-3 gap-y-2 font-momo text-lg">
        <div
          className="relative mb-4 flex items-center justify-end w-full min-h-[4.5rem] rotate-3 overflow-hidden whitespace-pre-wrap px-3 py-2 text-right"
          style={eventDetailColors[event.color]}
        >
          <dt className="event-detail-label font-bold flex items-center justify-end -bottom-6 -left-1 font-instrument absolute">WHEN</dt>
          <dd className="relative leading-none flex flex-col h-full items-center justify-center z-10 text-[var(--primary-black)]">
            {formatEventDate(event.event_date)}
            <br />
            <div className="text-sm text-right w-full">
              {event.all_day
                ? 'All day'
                : `${event.start_time?.slice(0, 5)}–${event.end_time?.slice(0, 5)} (${event.time_zone})`}
            </div>
          </dd>
        </div>
        <div
          className="relative mb-2 flex w-full min-h-[4.5rem] -rotate-2 items-center justify-end overflow-hidden whitespace-pre-wrap px-3 py-2 text-right"
          style={eventDetailColors[event.color]}
        >
          <dt className="event-detail-label font-bold -bottom-6 -left-1 font-instrument absolute">WHERE</dt>
          <dd className="relative z-10 m-0 flex w-full items-center justify-end gap-1 text-[var(--primary-black)]">
            <MapPin aria-hidden="true" className="size-5 shrink-0" />
            <span className="min-w-0 break-words">{event.location || 'Location not set'}</span>
          </dd>
        </div>

        {!isCreator && (
          <>
            <div
              className="relative flex w-full min-h-[4.5rem] rotate-1 items-center justify-end overflow-hidden px-3 py-2 whitespace-pre-wrap text-right"
              style={eventDetailColors[event.color]}
              
            >
              <div className="event-detail-label event-detail-label--response font-bold -bottom-5 -left-0 font-instrument text-nowrap absolute">YOUR RESPONSE</div>
              <dd className="z-10 m-0 text-[var(--primary-black)]">
                {event.response === 'pending' ? 'No response yet' : responseLabels[event.response]}
              </dd>
            </div>
          </>
        )}
        {!isCreator && event.description.trim() && (
          <div className="border-2 border-dashed border-[var(--primary-black)] p-3">
            <dt className="font-instrument text-xl italic">Description</dt>
            <dd className="m-0 mt-1 text-sm whitespace-pre-wrap break-words text-left">
              {event.description}
            </dd>
          </div>
        )}
      </dl>

      {event.picture_urls.length > 0 && (
        <div className="flex justify-center gap-2 border-2 border-dashed border-[var(--primary-black)] p-2">
          {event.picture_urls.map((url, index) => (
            url
              ? <PictureViewer
                  key={event.picture_paths[index]}
                  src={url}
                  alt={`Event picture ${index + 1}`}
                  fileName={event.picture_paths[index]?.split('/').pop() || `event-picture-${index + 1}`}
                  imageClassName="aspect-square w-full border-2 border-[var(--primary-black)] object-cover"
                />
              : <UnavailablePicture
                  key={event.picture_paths[index]}
                  label={`Event picture ${index + 1} unavailable`}
                />
          ))}
        </div>
      )}

      {!isCreator && (
        <fieldset className="flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2">
            {(['accepted', 'thinking', 'declined'] as const).map((response) => (
              <button
                key={response}
                type="button"
                aria-pressed={event.response === response}
                disabled={isResponding}
                onClick={() => void handleRespond(response)}
                className={`min-h-11 border-2 border-[var(--primary-black)] px-2 font-momo text-sm disabled:opacity-60 ${event.response === response ? 'bg-[var(--primary-yellow)]' : 'bg-transparent'}`}
              >
                {responseLabels[response]}
              </button>
            ))}
          </div>
          {error && <ErrorMarquee message={error} />}
        </fieldset>
      )}
    </div>
  )
}

function EventReviews({
  event,
  userId,
}: {
  event: PlanningEvent
  userId: string
}) {
  const queryClient = useQueryClient()
  const reviewsQuery = useQuery({
    queryKey: queryKeys.planningEventReviews(event.id),
    queryFn: () => loadPlanningEventReviews(event.id),
  })
  const [isReviewEditorOpen, setIsReviewEditorOpen] = useState(false)

  if (reviewsQuery.isPending) {
    return (
      <LoadingSkeleton topic="reviews" />
    )
  }

  if (reviewsQuery.isError && !reviewsQuery.data) {
    return (
      <div className="flex flex-col gap-3">
        <ErrorMarquee
          message={reviewsQuery.error instanceof Error
            ? reviewsQuery.error.message
            : 'Unable to load event reviews.'}
        />
        <button
          type="button"
          onClick={() => void reviewsQuery.refetch()}
          className="min-h-10 self-start border-2 border-[var(--primary-black)] px-3 font-momo"
        >
          Try again
        </button>
      </div>
    )
  }

  const reviews = reviewsQuery.data ?? []
  const ownReview = reviews.find((review) => review.reviewer_id === userId)

  return (
    <div className="flex flex-col gap-4">
      {reviewsQuery.isError && (
        <ErrorMarquee
          message={reviewsQuery.error instanceof Error
            ? reviewsQuery.error.message
            : 'Unable to refresh event reviews.'}
        />
      )}
      {reviews.length === 0 && <p className="font-momo">No reviews yet.</p>}
      {reviews.map((review) => (
        <article key={review.reviewer_id} className="border-2 border-dashed border-[var(--primary-gray)] bg-[var(--light-gray)] p-3">
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-momo text-xl">{review.reviewer_name}</h3>
            <span className="font-momo" aria-label={`${review.rating} out of 5 stars`}>
              {review.rating}/5 ★
            </span>
          </div>
          {review.comment && <p className="mt-2 whitespace-pre-wrap font-instrument text-xl leading-none text-justify">{review.comment}</p>}
          {review.picture_urls.length > 0 && (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {review.picture_urls.map((url, index) => (
                url
                  ? <PictureViewer
                      key={review.picture_paths[index]}
                      src={url}
                      alt={`Review picture ${index + 1} from ${review.reviewer_name}`}
                      fileName={review.picture_paths[index]?.split('/').pop() || `review-picture-${index + 1}`}
                      imageClassName="aspect-square w-full border border-[var(--primary-black)] object-cover"
                    />
                  : <UnavailablePicture
                      key={review.picture_paths[index]}
                      label={`Review picture ${index + 1} from ${review.reviewer_name} unavailable`}
                    />
              ))}
            </div>
          )}
        </article>
      ))}
      {event.response === 'accepted' ? (
        <>
          <button
            type="button"
            aria-expanded={isReviewEditorOpen}
            aria-controls="planning-review-editor"
            onClick={() => setIsReviewEditorOpen((isOpen) => !isOpen)}
            className="min-h-11 self-center border-2 border-[var(--primary-black)] bg-[var(--primary-yellow)] px-3 font-momo"
          >
            {isReviewEditorOpen
              ? 'Close review form'
              : ownReview ? 'Edit your review' : 'Write a review'}
          </button>
          <div id="planning-review-editor" hidden={!isReviewEditorOpen}>
            <ReviewEditor
              key={`${event.id}-${ownReview?.updated_at ?? 'new'}`}
              eventId={event.id}
              userId={userId}
              review={ownReview}
              onSaved={() => {
                void queryClient.invalidateQueries({
                  queryKey: queryKeys.planningEventReviews(event.id),
                })
              }}
            />
          </div>
        </>
      ) : (
        <p className="font-momo text-sm">Only accepted attendees can leave a review.</p>
      )}
    </div>
  )
}

function ReviewEditor({
  eventId,
  userId,
  review,
  onSaved,
}: {
  eventId: string
  userId: string
  review: PlanningEventReview | undefined
  onSaved: () => void
}) {
  const [rating, setRating] = useState(review?.rating ?? 5)
  const [comment, setComment] = useState(review?.comment ?? '')
  const [retainedPicturePaths, setRetainedPicturePaths] = useState(review?.picture_paths ?? [])
  const [pictureFiles, setPictureFiles] = useState<File[]>([])
  const reviewPicturePreviews = usePicturePreviewUrls()
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (submitEvent: FormEvent<HTMLFormElement>) => {
    submitEvent.preventDefault()
    setError('')
    setIsSaving(true)
    try {
      const removedPicturePaths = (review?.picture_paths ?? [])
        .filter((path) => !retainedPicturePaths.includes(path))
      await savePlanningEventReview(
        eventId,
        userId,
        rating,
        comment,
        pictureFiles,
        retainedPicturePaths,
        removedPicturePaths,
      )
      setPictureFiles([])
      onSaved()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save your review.')
    } finally {
      setIsSaving(false)
    }
  }

  const handlePictureSelection = (input: HTMLInputElement) => {
    const files = getInputFiles(input)
    if (files.length + retainedPicturePaths.length > 3) {
      setError('Max number of pictures are being exceeded.')
      return
    }
    if (files.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
      setError('Use JPG, PNG, or WebP pictures.')
      return
    }
    if (files.some((file) => file.size > 5 * 1024 * 1024)) {
      setError('Each picture must be 5 MB or smaller.')
      return
    }
    setError('')
    setPictureFiles(files)
    reviewPicturePreviews.replacePreviewUrls(files)
  }

  return (
    <form className="flex flex-col gap-3 border-t-2 border-[var(--primary-black)] pt-4" onSubmit={(event) => void handleSubmit(event)}>
      <h3 className="font-instrument text-2xl italic">{review ? 'Edit your review' : 'Write a review'}</h3>
      <fieldset>
        <legend className="mb-2 font-instrument text-xl">Your rating</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              aria-label={`${value} star${value === 1 ? '' : 's'}`}
              aria-pressed={rating === value}
              onClick={() => setRating(value)}
              className="grid size-10 place-items-center"
            >
              <Star
                aria-hidden="true"
                className={`size-6 ${value <= rating ? 'fill-[var(--primary-yellow)] text-[var(--primary-black)]' : 'text-[var(--primary-gray)]'}`}
              />
            </button>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1 font-instrument text-xl">
        Comment
        <textarea
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          maxLength={2000}
          rows={4}
          className="resize-y border-2 border-[var(--primary-black)] bg-[var(--light-yellow)] p-3 font-momo text-lg"
        />
      </label>
      {review && retainedPicturePaths.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="font-instrument text-xl">Current review pictures</p>
          <div className="grid grid-cols-3 gap-2">
            {review.picture_paths.map((path, index) => (
              retainedPicturePaths.includes(path) && (
                <div className="relative" key={path}>
                {review.picture_urls[index]
                  ? <PictureViewer
                      src={review.picture_urls[index]}
                      alt={`Review picture ${index + 1}`}
                      fileName={path.split('/').pop() || `review-picture-${index + 1}`}
                      imageClassName="aspect-square w-full border-2 border-[var(--primary-black)] object-cover"
                    />
                  : <UnavailablePicture label={`Review picture ${index + 1} unavailable`} />}
                  <button
                    type="button"
                    aria-label={`Remove review picture ${index + 1}`}
                    onClick={() => setRetainedPicturePaths((paths) => paths.filter((current) => current !== path))}
                    className="absolute right-1 top-1 grid size-7 place-items-center border border-[var(--primary-black)] bg-[var(--bg)] font-momo"
                  >
                    ×
                  </button>
                </div>
              )
            ))}
          </div>
        </div>
      )}
      <PictureUpload
        id="planning-review-picture-upload"
        files={pictureFiles}
        previewUrls={reviewPicturePreviews.previewUrls}
        onChange={handlePictureSelection}
        helperText="Up to 3 pictures, 5 MB each. JPG, PNG, or WebP."
      />
      {error && <ErrorMarquee message={error} />}
      <button
        type="submit"
        disabled={isSaving}
        className="min-h-11 border-2 border-[var(--primary-black)] bg-[var(--primary-yellow)] px-3 font-momo disabled:opacity-60"
      >
        {isSaving ? 'Saving…' : review ? 'Update review' : 'Post review'}
      </button>
    </form>
  )
}

export default PlanningEventDialog
