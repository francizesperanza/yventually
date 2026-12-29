import { BellIcon, PenTool } from 'lucide-react'

import Calendar from './Calendar'
import NotificationMarquee from './NotificationMarquee'
import './App.css'

const notificationMessages = ['Nagpapatrol ina reformina', 'ang sarap mo, pia!', "dumadagsang mga tae, este mga tao..."]

function App() {
  return (
    <>
      <div className="min-h-dvh flex flex-col pt-10 items-center justify-start">
        <div id="home-logo" className="wordmark italic w-full pr-6 text-right">yventually</div>
        <div id="home-upper-div" className="flex gap-3 flex-col w-full justify-between items-center px-2">
          <div className="font-momo flex w-full items-center">
            From:
            <span className="pl-2 text-3xl italic font-instrument">John</span>
            <PenTool aria-hidden="true" className="ml-2 size-5 -rotate-90" />
          </div>
          <div id="messages" className="relative overflow-hidden mail-background flex min-h-[18vh] w-full items-end">
            <div className="flex items-end pl-1 text-4xl leading-none">Mail</div>
            <div className="absolute -right-5 -bottom-10 ws-stamp h-full w-1/3"></div>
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
        <div id="home-lower-div" className="flex flex-col gap-3 w-full mt-30 h-[3rem] items-center justify-end">
          <div className="font-momo flex w-full items-center justify-end mr-4">
            To:
            <span className="pl-2 text-3xl italic font-instrument">Jane</span>
          </div>
          <div className='w-full flex justify-end bg-[var(--primary-yellow)] text-2xl px-3 py-2 pt-10 items-end font-momo'>
            Say Goodbye
          </div>
        </div>
      </div> 
    </>
  )
}

export default App
