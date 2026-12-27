import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// jsdom has no modal dialogs. This is the part of them the app relies on.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}
Element.prototype.scrollIntoView = vi.fn()

afterEach(() => {
  localStorage.clear()
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
