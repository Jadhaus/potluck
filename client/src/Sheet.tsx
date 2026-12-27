import { useEffectEvent, useId, useLayoutEffect, useRef, type ReactNode } from 'react'

/**
 * A panel over the page. The page stays where it was and can't be used until the sheet is gone.
 * onLeave is only a request (Escape, the back gesture, a tap outside): the owner decides.
 */
export function Sheet(props: { title: string; onLeave: () => void; children: ReactNode }) {
  const titleId = useId()
  const ref = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const pressedOutside = useRef(false)
  const leave = useEffectEvent(props.onLeave)

  useLayoutEffect(() => {
    const dialog = ref.current!
    const cancel = (event: Event) => {
      // Some can't be stopped. Then "close" follows, and asking twice would cancel out.
      if (!event.cancelable) return
      event.preventDefault()
      leave()
    }
    // Browsers may close it without asking the second time. Reopen it, then ask.
    const closed = () => {
      if (dialog.open) return
      dialog.showModal()
      leave()
    }
    dialog.addEventListener('cancel', cancel)
    dialog.addEventListener('close', closed)
    dialog.showModal()
    // Start at the title, so a phone doesn't open its keyboard over the form.
    titleRef.current?.focus()
    return () => {
      // Stop listening first: closing it here is final.
      dialog.removeEventListener('cancel', cancel)
      dialog.removeEventListener('close', closed)
      dialog.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Both must be outside, so selecting text and letting go outside doesn't count.
      onPointerDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget
      }}
      onClick={(event) => {
        if (pressedOutside.current && event.target === event.currentTarget) props.onLeave()
      }}
      className="sheet mx-auto mt-auto mb-0 max-h-[90dvh] w-full max-w-xl scroll-pb-24 overflow-y-auto rounded-t-card bg-card text-ink backdrop:bg-black/50 sm:my-auto sm:rounded-card"
    >
      <div className="grid gap-4 px-4 pt-4">
        <h2
          id={titleId}
          ref={titleRef}
          tabIndex={-1}
          className="text-[1.375rem] leading-[1.15] wrap-anywhere outline-none"
        >
          {props.title}
        </h2>
        {props.children}
      </div>
    </dialog>
  )
}
