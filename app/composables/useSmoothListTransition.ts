import type { ComponentPublicInstance, Ref } from 'vue'

const HEIGHT_TRANSITION_MS = 260
const HEIGHT_TRANSITION_EASING = 'cubic-bezier(0.16, 1, 0.3, 1)'

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Smoothly animates a TransitionGroup container's height and pins leaving
 * children in place so parent cards, sibling rows, and trailing controls
 * reposition without sudden jumps.
 */
export function useSmoothListTransition(
  groupRef: Ref<ComponentPublicInstance | null>,
  isSuppressed: () => boolean = () => false,
) {
  let startHeight: number | null = null
  let cleanupTimer: ReturnType<typeof setTimeout> | null = null
  let activeEndHandler: ((e: TransitionEvent) => void) | null = null

  function getContainer(): HTMLElement | null {
    const el = groupRef.value?.$el
    return el instanceof HTMLElement ? el : null
  }

  function clearActiveListeners(container: HTMLElement) {
    if (cleanupTimer) {
      clearTimeout(cleanupTimer)
      cleanupTimer = null
    }
    if (activeEndHandler) {
      container.removeEventListener('transitionend', activeEndHandler)
      activeEndHandler = null
    }
  }

  function resetStyles(container: HTMLElement) {
    clearActiveListeners(container)
    container.style.height = ''
    container.style.transition = ''
    container.style.clipPath = ''
    container.style.isolation = ''
  }

  function prepare() {
    const container = getContainer()
    if (!container || isSuppressed() || prefersReducedMotion()) {
      startHeight = null
      return
    }

    clearActiveListeners(container)
    startHeight = container.getBoundingClientRect().height
    container.style.transition = 'none'
    container.style.height = `${startHeight}px`
    container.style.clipPath = 'inset(-8px -8px -2px -8px)'
    container.style.isolation = 'isolate'
  }

  function onBeforeLeave(el: Element) {
    if (isSuppressed() || prefersReducedMotion()) return
    const container = getContainer()
    if (!container || !(el instanceof HTMLElement)) return

    const elRect = el.getBoundingClientRect()
    const parentRect = container.getBoundingClientRect()

    el.style.position = 'absolute'
    el.style.left = `${elRect.left - parentRect.left}px`
    el.style.top = `${elRect.top - parentRect.top}px`
    el.style.width = `${elRect.width}px`
    el.style.height = `${elRect.height}px`
    el.style.margin = '0'
    el.style.pointerEvents = 'none'
    el.style.zIndex = '-1'
  }

  async function run(mutate: () => void) {
    prepare()
    mutate()
    await nextTick()

    const container = getContainer()
    if (!container || startHeight === null) return

    const initialHeight = startHeight
    startHeight = null

    container.style.transition = 'none'
    container.style.height = 'auto'
    const endHeight = container.getBoundingClientRect().height

    if (Math.abs(endHeight - initialHeight) < 0.5) {
      resetStyles(container)
      return
    }

    container.style.height = `${initialHeight}px`
    void container.offsetHeight

    container.style.transition = `height ${HEIGHT_TRANSITION_MS}ms ${HEIGHT_TRANSITION_EASING}`
    container.style.height = `${endHeight}px`

    const finish = () => resetStyles(container)
    activeEndHandler = (e: TransitionEvent) => {
      if (e.target === container && e.propertyName === 'height') {
        finish()
      }
    }
    container.addEventListener('transitionend', activeEndHandler)
    cleanupTimer = setTimeout(finish, HEIGHT_TRANSITION_MS + 60)
  }

  onBeforeUnmount(() => {
    const container = getContainer()
    if (container) {
      clearActiveListeners(container)
    }
  })

  return {
    run,
    onBeforeLeave,
  }
}
