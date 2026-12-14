import type { Ref } from 'vue'

let supportsDisplayTransition: boolean | undefined

function canTransitionDisplay(): boolean {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false
  }
  const probe = document.createElement('div')
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;'
  document.body.appendChild(probe)
  getComputedStyle(probe).display
  probe.style.display = 'none'
  supportsDisplayTransition = getComputedStyle(probe).display === 'block'
  probe.remove()
  return supportsDisplayTransition
}

function supportsTopLayerExit(): boolean {
  return Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay()
}

export function useDialogTopLayer(
  dialogRef: Ref<HTMLDialogElement | null>,
  onClosed: () => void,
) {
  async function closeTopLayer(dialog: HTMLDialogElement) {
    if (!dialog.open) return
    if (!supportsTopLayerExit()) {
      if (dialog.hasAttribute('data-closing')) return
      dialog.setAttribute('data-closing', '')
      const animations = dialog.getAnimations({ subtree: true })
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((resolve) => setTimeout(resolve, 600)),
        ])
      }
      if (!dialog.hasAttribute('data-closing')) return
      dialog.removeAttribute('data-closing')
    }
    if (dialog.open) {
      dialog.close()
    }
  }

  function openDialog() {
    const dialog = dialogRef.value
    if (!dialog) return
    dialog.removeAttribute('data-closing')
    if (!dialog.open) {
      dialog.showModal()
    }
  }

  function requestClose() {
    if (dialogRef.value) {
      void closeTopLayer(dialogRef.value)
    }
  }

  function handleDialogClose() {
    if (dialogRef.value) {
      dialogRef.value.removeAttribute('data-closing')
      dialogRef.value.returnValue = ''
    }
    onClosed()
  }

  onMounted(() => {
    const dialog = dialogRef.value
    if (!dialog) return

    dialog.addEventListener('cancel', (event) => {
      event.preventDefault()
      void closeTopLayer(dialog)
    })

    // Fallback for browsers without native closedby="any" support
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect()
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
      }
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e)
      })
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e)) {
          void closeTopLayer(dialog)
        }
      })
    }
  })

  return {
    openDialog,
    closeTopLayer,
    requestClose,
    handleDialogClose,
  }
}
