import { useEffect, useState } from 'react'

import loadingGif from '../assets/yventually_loading.gif'

type LoadingTopic = 'app' | 'events' | 'mail' | 'pals' | 'reviews'

const loadingMessages: Record<LoadingTopic, string[]> = {
  app: ['Getting your calendar ready…', 'Fetching your pals…', 'Almost there…'],
  events: ['Gathering your plans…', 'Marking your dates…', 'Finding your events…'],
  mail: ['Carrying your mail…', 'Sorting your letters…', 'Delivering your messages…'],
  pals: ['Fetching your pals…', 'Gathering your plans…', 'Finding your people…'],
  reviews: ['Gathering your reviews…', 'Reading the memories…', 'Finding the kind words…'],
}

type LoadingSkeletonProps = {
  topic: LoadingTopic
  className?: string
}

function LoadingSkeleton({ topic, className = '' }: LoadingSkeletonProps) {
  const [messageIndex, setMessageIndex] = useState(0)
  const messages = loadingMessages[topic]

  useEffect(() => {
    const interval = window.setInterval(() => {
      setMessageIndex((index) => (index + 1) % messages.length)
    }, 1800)

    return () => window.clearInterval(interval)
  }, [messages])

  return (
    <div className={`w-full ${className}`} aria-busy="true">
      <div className="flex min-h-40 w-full flex-col items-center justify-center border-2 border-dashed border-[var(--light-gray)] bg-[var(--light-yellow)] px-4 py-3 text-center">
        <img
          src={loadingGif}
          alt=""
          aria-hidden="true"
          className="size-28 object-contain"
        />
        <p className="font-instrument text-xl italic" aria-live="polite">
          {messages[messageIndex]}
        </p>
      </div>
    </div>
  )
}

export default LoadingSkeleton
