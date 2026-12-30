import { BellIcon, PenTool } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import Calendar from './Calendar'
import NotificationMarquee from './NotificationMarquee'
import './App.css'

const notificationMessages = ['Nagpapatrol ina reformina', 'ang sarap mo, pia!', "dumadagsang mga tae, este mga tao..."]

type AppProps = {
  username: string
  onLogout: () => Promise<void>
}

function App({ username, onLogout }: AppProps) {
  const [logoutError, setLogoutError] = useState('')
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const navigate = useNavigate()

  const handleSayGoodbye = async () => {
    setLogoutError('')
    setIsLoggingOut(true)

    try {
      await onLogout()
      navigate('/login', { replace: true })
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : 'Unable to log out. Please try again.')
    } finally {
      setIsLoggingOut(false)
    }
  }

  return (
    <>
      <div className="mx-auto min-h-dvh w-full max-w-[28rem] flex flex-col pt-10 items-center justify-start">
        <div id="home-logo" className="wordmark italic w-full pr-6 text-right">yventually</div>
        <div id="home-upper-div" className="flex gap-3 flex-col w-full justify-between items-center px-2">
          <div className="font-momo flex w-full items-center">
            From:
            <span className="pl-2 text-3xl italic font-instrument">John</span>
            <PenTool aria-hidden="true" className="ml-2 size-5 -rotate-90" />
          </div>
          <div id="messages" className="relative overflow-hidden mail-background flex min-h-[18vh] w-full items-end">
            <div className="flex items-end pl-1 text-4xl leading-none">Mail</div>
            <div className="absolute -right-5 -bottom-10 ws-stamp h-full w-[30%]"></div>
            <div className="rounded-full absolute top-0 right-0 bg-[var(--primary-yellow)] border-5 border-[var(--primary-black)] py-0.3 px-2 text-xl font-momo">2</div>
          </div>
        </div>
        <Calendar />
        <div id="notif-div" className="flex gap-3 w-full justify-between bg-[var(--dark-yellow)] h-[3rem] items-center">
          <div className="font-momo px-2 text-3xl items-center bg-[var(--primary-yellow)] flex h-full">
            3
            <span>
              <BellIcon aria-hidden="true" className="ml-2 size-8 rotate-25 fill-black text-black" />
            </span>
          </div>
          <NotificationMarquee messages={notificationMessages} />
        </div>
        <div id="home-lower-div" className="pt-20 flex flex-col gap-3 w-full mt-30 h-[3rem] items-center justify-end">
          <div className="font-momo flex w-full items-center justify-end mr-4">
            To:
            <span className="pl-2 text-3xl italic font-instrument">{username}</span>
          </div>
          {logoutError && (
            <p className="font-momo text-sm text-[var(--dark-red)]" role="alert">{logoutError}</p>
          )}
          <button
            type="button"
            onClick={handleSayGoodbye}
            disabled={isLoggingOut}
            aria-label="Say Goodbye and log out"
            className="relative flex w-full cursor-pointer items-end justify-end overflow-hidden border-0 bg-[var(--primary-yellow)] px-3 py-2 pt-20 font-momo text-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary-black)] disabled:cursor-wait disabled:opacity-70"
          >
            <span aria-hidden="true" className="door pointer-events-none absolute -bottom-0 left-0 z-1 h-[150%] w-[80%]" />
            <span className="y-outline relative z-3">
              {isLoggingOut ? 'Goodbye…' : 'Say Goodbye'}
            </span>
          </button>
        </div>
      </div> 
    </>
  )
}

export default App
