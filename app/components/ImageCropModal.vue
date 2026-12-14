<script setup lang="ts">
import type { CropTarget, ImageCropConfig } from '~/types/chart'
import { loadImageElement, resizeImageFile } from '~/utils/imageProcessor'

const props = defineProps<{
  target: CropTarget | null
}>()

const emit = defineEmits<{
  close: []
  save: [config: ImageCropConfig]
  remove: []
}>()

const dialogRef = ref<HTMLDialogElement | null>(null)
const previewCanvasRef = ref<HTMLCanvasElement | null>(null)

const currentSrc = ref('')
const zoom = ref(1)
const offsetX = ref(0)
const offsetY = ref(0)

const isDragging = ref(false)
let dragStartX = 0
let dragStartY = 0
let dragInitOffsetX = 0
let dragInitOffsetY = 0

const { openDialog, closeTopLayer, requestClose, handleDialogClose } = useDialogTopLayer(
  dialogRef,
  () => emit('close'),
)

watch(
  () => props.target,
  async (newTarget) => {
    const dialog = dialogRef.value
    if (!dialog) return

    if (newTarget) {
      currentSrc.value = newTarget.image.src
      zoom.value = newTarget.image.zoom ?? 1
      offsetX.value = newTarget.image.offsetX ?? 0
      offsetY.value = newTarget.image.offsetY ?? 0
      openDialog()
      await nextTick()
      await drawPreview()
    } else if (dialog.open) {
      await closeTopLayer(dialog)
    }
  },
)

watch([zoom, offsetX, offsetY], () => {
  drawPreview()
})

async function drawPreview() {
  const canvas = previewCanvasRef.value
  const target = props.target
  if (!canvas || !target) return

  const size = 240
  const dpr = window.devicePixelRatio || 1
  canvas.width = size * dpr
  canvas.height = size * dpr

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.save()
  ctx.scale(dpr, dpr)
  ctx.clearRect(0, 0, size, size)

  // Checkerboard background
  ctx.fillStyle = '#F1F5F9'
  ctx.fillRect(0, 0, size, size)

  try {
    const img = await loadImageElement(currentSrc.value || target.image.src)
    const cx = size / 2
    const cy = size / 2
    const radius = size * 0.44

    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.clip()

    const imgW = img.naturalWidth || img.width
    const imgH = img.naturalHeight || img.height
    const baseScale = Math.max((radius * 2) / imgW, (radius * 2) / imgH)
    const drawW = imgW * baseScale * zoom.value
    const drawH = imgH * baseScale * zoom.value
    const maxPanX = Math.max(0, (drawW - radius * 2) / 2)
    const maxPanY = Math.max(0, (drawH - radius * 2) / 2)

    const dx = cx - drawW / 2 + offsetX.value * maxPanX
    const dy = cy - drawH / 2 + offsetY.value * maxPanY

    ctx.drawImage(img, dx, dy, drawW, drawH)
    ctx.restore()

    // Ring outline
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.strokeStyle = '#0F172A'
    ctx.lineWidth = 2.5
    ctx.stroke()
  } catch {
    // Ignore load failure
  }

  ctx.restore()
}

function onPointerDown(e: PointerEvent) {
  isDragging.value = true
  dragStartX = e.clientX
  dragStartY = e.clientY
  dragInitOffsetX = offsetX.value
  dragInitOffsetY = offsetY.value
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!isDragging.value) return
  const sensitivity = 1 / 75
  const nextX = dragInitOffsetX + (e.clientX - dragStartX) * sensitivity
  const nextY = dragInitOffsetY + (e.clientY - dragStartY) * sensitivity
  offsetX.value = Math.max(-1, Math.min(1, Number(nextX.toFixed(2))))
  offsetY.value = Math.max(-1, Math.min(1, Number(nextY.toFixed(2))))
}

function onPointerUp(e: PointerEvent) {
  if (!isDragging.value) return
  isDragging.value = false
  try {
    ;(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId)
  } catch {
    // Ignore
  }
}

function onWheel(e: WheelEvent) {
  const delta = -e.deltaY * 0.002
  zoom.value = Math.max(1, Math.min(3, Number((zoom.value + delta).toFixed(2))))
}

function resetCrop() {
  zoom.value = 1
  offsetX.value = 0
  offsetY.value = 0
}

async function handleReplaceImage(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  try {
    currentSrc.value = await resizeImageFile(file, 512)
    resetCrop()
    await drawPreview()
  } catch (err) {
    console.error('Failed to process image:', err)
  }
}

function handleSave() {
  if (!props.target) return
  emit('save', {
    src: currentSrc.value || props.target.image.src,
    zoom: zoom.value,
    offsetX: offsetX.value,
    offsetY: offsetY.value,
  })
}
</script>

<template>
  <dialog
    ref="dialogRef"
    closedby="any"
    aria-labelledby="crop-modal-title"
    class="m-auto w-[92vw] max-w-sm rounded-2xl border-0 bg-white p-0 text-stone-900 shadow-xl"
    @close="handleDialogClose"
  >
    <div class="p-5">
      <div class="mb-4 flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h1 id="crop-modal-title" class="text-sm font-bold text-stone-900">
            이미지 보정
          </h1>
          <p v-if="target" class="truncate text-xs text-stone-600">
            {{ target.label }}
          </p>
        </div>
          <button
            type="button"
            class="target-control inline-flex items-center justify-center rounded-lg p-1 text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
            aria-label="닫기"
            @click="requestClose"
          >
          <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <!-- Interactive Circular Preview -->
      <div class="mb-5 flex justify-center">
        <div
          class="relative h-60 w-60 cursor-grab overflow-hidden rounded-2xl bg-stone-100 select-none active:cursor-grabbing"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
          @wheel.prevent="onWheel"
        >
          <canvas ref="previewCanvasRef" class="h-full w-full touch-none" />
        </div>
      </div>

      <!-- Sliders -->
      <div class="space-y-3">
        <div>
          <div class="mb-1 flex justify-between text-xs font-medium text-stone-700">
            <label for="crop-zoom">확대</label>
            <span class="tabular-nums text-stone-600">{{ zoom.toFixed(2) }}×</span>
          </div>
          <input
            id="crop-zoom"
            v-model.number="zoom"
            type="range"
            min="1"
            max="3"
            step="0.05"
            class="min-h-8 w-full accent-stone-900"
          />
        </div>

        <div>
          <div class="mb-1 flex justify-between text-xs font-medium text-stone-700">
            <label for="crop-offset-x">가로</label>
            <span class="tabular-nums text-stone-600">{{ Math.round(offsetX * 100) }}%</span>
          </div>
          <input
            id="crop-offset-x"
            v-model.number="offsetX"
            type="range"
            min="-1"
            max="1"
            step="0.02"
            class="min-h-8 w-full accent-stone-900"
          />
        </div>

        <div>
          <div class="mb-1 flex justify-between text-xs font-medium text-stone-700">
            <label for="crop-offset-y">세로</label>
            <span class="tabular-nums text-stone-600">{{ Math.round(offsetY * 100) }}%</span>
          </div>
          <input
            id="crop-offset-y"
            v-model.number="offsetY"
            type="range"
            min="-1"
            max="1"
            step="0.02"
            class="min-h-8 w-full accent-stone-900"
          />
        </div>
      </div>

      <!-- Actions -->
      <div class="mt-5 flex items-center justify-between gap-2 pt-2">
        <div class="flex items-center gap-1">
          <button
            type="button"
            class="target-control inline-flex items-center justify-center rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
            @click="resetCrop"
          >
            초기화
          </button>
          <label
            class="target-control inline-flex cursor-pointer items-center justify-center rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
          >
            교체
            <input type="file" accept="image/*" class="sr-only" @change="handleReplaceImage" />
          </label>
          <button
            type="button"
            class="target-control inline-flex items-center justify-center rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
            @click="emit('remove')"
          >
            삭제
          </button>
        </div>

        <div class="flex items-center gap-1.5">
          <button
            type="button"
            class="target-control inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
            @click="requestClose"
          >
            취소
          </button>
          <button
            type="button"
            autofocus
            class="target-control inline-flex items-center justify-center rounded-lg bg-stone-900 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-stone-800"
            @click="handleSave"
          >
            적용
          </button>
        </div>
      </div>
    </div>
  </dialog>
</template>
