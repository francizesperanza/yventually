type NotificationMarqueeProps = {
  messages: string[]
}

function NotificationMarquee({ messages }: NotificationMarqueeProps) {
  if (messages.length === 0) return null

  return (
    <div id="notif-message" className="notification-marquee">
      <div className="notification-marquee__track">
        {[false, true].map((isDuplicate) => (
          <div
            className="notification-marquee__group"
            aria-hidden={isDuplicate}
            key={isDuplicate ? 'duplicate' : 'messages'}
          >
            {messages.map((message, index) => (
              <span className="notification-marquee__message" key={`${index}-${message}`}>
                {message}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export default NotificationMarquee
