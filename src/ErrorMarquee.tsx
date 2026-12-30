import { AlertTriangle } from 'lucide-react'

type ErrorMarqueeProps = {
  message: string
}

function ErrorMarquee({ message }: ErrorMarqueeProps) {
  return (
    <div className="error-marquee" role="alert">
      <span className="error-marquee__icon-wrap" aria-hidden="true">
        <AlertTriangle className="error-marquee__icon" />
      </span>
      <span className="sr-only">{message}</span>
      <div className="error-marquee__viewport" aria-hidden="true">
        <div className="error-marquee__track">
          {[0, 1].map((group) => (
            <div className="error-marquee__group" key={group}>
              <span>{message}</span>
              <span>{message}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default ErrorMarquee
