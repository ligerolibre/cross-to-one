<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import type { ChartNode, ChartRow, CropTarget, NodeConnectorOverride, RowOverlapOverride } from '~/types/chart'
import { createEmptyNode } from '~/utils/defaultState'
import { resizeImageFile } from '~/utils/imageProcessor'
import { PLACEHOLDER_BG_COLOR, PLACEHOLDER_ICON_COLOR } from '~/utils/placeholders'

const props = defineProps<{
  row: ChartRow
  rowIndex: number
  totalRows: number
  highlightColor: string
  suppressListTransition?: boolean
}>()

const emit = defineEmits<{
  moveUp: []
  moveDown: []
  remove: []
  openCrop: [target: CropTarget]
  dragStart: [index: number]
  dragOver: [index: number]
  drop: [index: number]
  limitReached: [message: string]
  nodeAdded: [count: number]
}>()

const canDrag = ref(false)
const nodesGroupRef = ref<ComponentPublicInstance | null>(null)
const nodesTransition = useSmoothListTransition(
  nodesGroupRef,
  () => Boolean(props.suppressListTransition),
)

async function handleImageUpload(event: Event, node: ChartNode | null) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  try {
    const dataUrl = await resizeImageFile(file, 512)
    const config = {
      src: dataUrl,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
    }
    if (node) {
      node.image = config
    } else {
      props.row.profileImage = config
    }
  } catch (err) {
    console.error('Failed to process image:', err)
  }
}

function triggerCrop(node: ChartNode | null, label: string) {
  const img = node ? node.image : props.row.profileImage
  if (!img) return
  emit('openCrop', {
    rowId: props.row.id,
    nodeId: node ? node.id : null,
    label,
    image: img,
  })
}

function addNode() {
  if (props.row.nodes.length >= 16) {
    emit('limitReached', '항목은 한 줄에 최대 16개까지 추가할 수 있습니다.')
    return
  }
  nodesTransition.run(() => {
    props.row.nodes.push(createEmptyNode())
  })
  emit('nodeAdded', props.row.nodes.length)
}

function removeNode(index: number) {
  if (props.row.nodes.length <= 1) return
  nodesTransition.run(() => {
    props.row.nodes.splice(index, 1)
  })
}

function moveNode(index: number, delta: -1 | 1) {
  const targetIdx = index + delta
  if (targetIdx < 0 || targetIdx >= props.row.nodes.length) return
  const [item] = props.row.nodes.splice(index, 1)
  if (item) {
    props.row.nodes.splice(targetIdx, 0, item)
  }
}

function isMobileDragDisabled(pointerType?: string): boolean {
  if (pointerType === 'touch') return true
  if (typeof window === 'undefined') return false
  return window.innerWidth < 1024 || window.matchMedia('(pointer: coarse)').matches
}

function handleDragHandlePointerDown(event: PointerEvent) {
  if (isMobileDragDisabled(event.pointerType)) {
    canDrag.value = false
    return
  }
  canDrag.value = true
}

function handleDragStart(event: DragEvent) {
  if (!canDrag.value || isMobileDragDisabled()) {
    event.preventDefault()
    canDrag.value = false
    return
  }
  emit('dragStart', props.rowIndex)
}

function handleDragEnd() {
  canDrag.value = false
}

const connectorOverrides: { value: NodeConnectorOverride; label: string }[] = [
  { value: 'inherit', label: '기본' },
  { value: 'solid', label: '실선' },
  { value: 'arrow', label: '화살표' },
  { value: 'none', label: '없음' },
]

const overlapOptions: { value: RowOverlapOverride; label: string }[] = [
  { value: 'inherit', label: '기본' },
  { value: 'on', label: '켜기' },
  { value: 'off', label: '끄기' },
]
</script>

<template>
  <article
    :draggable="canDrag"
    class="space-y-4 rounded-2xl bg-white p-5"
    @dragstart="handleDragStart"
    @dragend="handleDragEnd"
    @dragover.prevent="emit('dragOver', rowIndex)"
    @drop.prevent="emit('drop', rowIndex)"
  >
    <!-- Row Header: Handle + Profile + Actions -->
    <div class="flex items-center justify-between gap-2">
      <div class="flex min-w-0 flex-1 items-center gap-2">
        <button
          type="button"
          class="target-control hidden cursor-grab items-center justify-center rounded-lg p-1 text-stone-500 transition hover:bg-stone-100 hover:text-stone-700 active:cursor-grabbing lg:inline-flex"
          aria-label="순서 이동"
          @pointerdown="handleDragHandlePointerDown"
          @pointerup="canDrag = false"
          @pointercancel="canDrag = false"
          @pointerleave="canDrag = false"
        >
          <svg class="h-4 w-4" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <circle cx="5.5" cy="3.5" r="1.2" />
            <circle cx="10.5" cy="3.5" r="1.2" />
            <circle cx="5.5" cy="8" r="1.2" />
            <circle cx="10.5" cy="8" r="1.2" />
            <circle cx="5.5" cy="12.5" r="1.2" />
            <circle cx="10.5" cy="12.5" r="1.2" />
          </svg>
        </button>

        <!-- Profile Avatar -->
        <div class="relative shrink-0">
          <template v-if="row.profileImage">
            <button
              type="button"
              class="block h-11 w-11 overflow-hidden rounded-full bg-stone-100 ring-1 ring-stone-300 transition hover:ring-2 hover:ring-stone-500"
              aria-label="프로필 이미지 보정"
              @click="triggerCrop(null, row.profileName || '프로필')"
            >
              <img :src="row.profileImage.src" alt="프로필" class="h-full w-full object-cover" />
            </button>
            <label
              class="absolute -bottom-0.5 -right-0.5 z-10 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-white text-stone-700 shadow-sm ring-1 ring-stone-300 transition hover:bg-stone-100 hover:text-stone-900"
              aria-label="프로필 사진 교체"
              title="사진 교체"
            >
              <svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              <input type="file" accept="image/*" class="sr-only" @change="handleImageUpload($event, null)" />
            </label>
          </template>
          <template v-else>
            <label
              class="flex h-11 w-11 cursor-pointer items-center justify-center overflow-hidden rounded-full ring-1 ring-stone-300 transition hover:opacity-90 hover:ring-2 hover:ring-stone-500 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-stone-900"
              :style="{ backgroundColor: PLACEHOLDER_BG_COLOR, color: PLACEHOLDER_ICON_COLOR }"
              aria-label="프로필 이미지 업로드"
            >
              <svg class="h-full w-full" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="12" cy="8.5" r="3.8" />
                <path d="M3.8 24.2A8.2 10.1 0 0 1 20.2 24.2Z" />
              </svg>
              <input type="file" accept="image/*" class="sr-only" @change="handleImageUpload($event, null)" />
            </label>
            <span
              class="pointer-events-none absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-stone-800 text-white shadow-xs ring-2 ring-white"
              aria-hidden="true"
            >
              <svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 5v14m7-7H5" />
              </svg>
            </span>
          </template>
        </div>

        <input
          :value="row.profileName"
          type="text"
          aria-label="참여자 이름"
          placeholder="이름"
          class="min-h-10 min-w-0 flex-1 rounded-xl bg-stone-100/80 px-3 py-1.5 text-sm font-semibold text-stone-900 placeholder:text-stone-500 focus:bg-stone-100 focus:outline-none focus:ring-2 focus:ring-stone-900/40"
          @input="row.profileName = ($event.target as HTMLInputElement).value"
        />
      </div>

      <div class="flex shrink-0 items-center gap-1">
        <button
          type="button"
          :disabled="rowIndex === 0"
          class="target-control inline-flex items-center justify-center rounded-lg p-1.5 text-stone-600 transition hover:bg-stone-100 hover:text-stone-900 disabled:opacity-30 disabled:hover:bg-transparent"
          aria-label="위로 이동"
          @click="emit('moveUp')"
        >
          <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="m18 15-6-6-6 6" />
          </svg>
        </button>
        <button
          type="button"
          :disabled="rowIndex === totalRows - 1"
          class="target-control inline-flex items-center justify-center rounded-lg p-1.5 text-stone-600 transition hover:bg-stone-100 hover:text-stone-900 disabled:opacity-30 disabled:hover:bg-transparent"
          aria-label="아래로 이동"
          @click="emit('moveDown')"
        >
          <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="m6 9 6 6 6-6" />
          </svg>
        </button>
        <button
          type="button"
          :disabled="totalRows <= 1"
          class="target-control inline-flex items-center justify-center rounded-lg p-1.5 text-stone-600 transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30 disabled:hover:bg-transparent"
          aria-label="행 삭제"
          @click="emit('remove')"
        >
          <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>

    <!-- Row Options: Unified Comment & Overlap -->
    <div class="space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <label class="target-control inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-700">
          <input v-model="row.useUnifiedComment" type="checkbox" class="h-4 w-4 rounded accent-stone-900" />
          한 줄 코멘트
        </label>

        <div class="flex items-center gap-1.5">
          <span class="text-xs font-medium text-stone-600">사진 겹침</span>
          <div class="inline-flex gap-0.5 rounded-lg bg-stone-100 p-0.5 text-xs" role="group" aria-label="사진 겹침">
            <button
              v-for="opt in overlapOptions"
              :key="opt.value"
              type="button"
              :aria-pressed="(row.overlapNodes ?? 'inherit') === opt.value"
              class="target-control rounded-md px-2 py-1 font-medium transition"
              :class="
                (row.overlapNodes ?? 'inherit') === opt.value
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              "
              @click="row.overlapNodes = opt.value"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
      </div>
      <Transition name="fade-slide">
        <input
          v-if="row.useUnifiedComment"
          :value="row.unifiedComment"
          type="text"
          aria-label="한 줄 코멘트"
          placeholder="행 하단에 표시할 코멘트"
          class="min-h-10 w-full rounded-xl bg-stone-100/80 px-3 py-1.5 text-xs text-stone-900 placeholder:text-stone-500 focus:bg-stone-100 focus:outline-none focus:ring-2 focus:ring-stone-900/40"
          @input="row.unifiedComment = ($event.target as HTMLInputElement).value"
        />
      </Transition>
    </div>

    <!-- Nodes -->
    <div class="space-y-2.5">
      <div class="flex items-center justify-between">
        <span class="text-xs font-medium text-stone-600">항목</span>
        <button
          type="button"
          :aria-disabled="row.nodes.length >= 16"
          class="target-control inline-flex items-center justify-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-stone-700 transition"
          :class="row.nodes.length >= 16 ? 'opacity-40' : 'hover:bg-stone-100 hover:text-stone-900'"
          @click="addNode"
        >
          <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 5v14m7-7H5" />
          </svg>
          추가
        </button>
      </div>

      <TransitionGroup
        ref="nodesGroupRef"
        :css="!suppressListTransition"
        name="list"
        tag="div"
        class="relative grid gap-2.5 sm:grid-cols-2"
        @before-leave="nodesTransition.onBeforeLeave"
      >
        <div
          v-for="(node, nIdx) in row.nodes"
          :key="node.id"
          class="flex flex-col gap-2.5 rounded-xl p-3 transition-colors"
          :class="node.highlighted ? 'bg-stone-100 ring-1 ring-stone-400' : 'bg-stone-50'"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="relative shrink-0">
              <template v-if="node.image">
                <button
                  type="button"
                  class="block h-11 w-11 overflow-hidden rounded-full bg-white ring-2 transition hover:opacity-90"
                  :style="{ '--tw-ring-color': node.highlighted ? highlightColor : '#a8a29e' }"
                  aria-label="이미지 보정"
                  @click="triggerCrop(node, node.title || `항목 ${nIdx + 1}`)"
                >
                  <img :src="node.image.src" :alt="node.title || `항목 ${nIdx + 1}`" class="h-full w-full object-cover" />
                </button>
                <label
                  class="absolute -bottom-0.5 -right-0.5 z-10 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-white text-stone-700 shadow-sm ring-1 ring-stone-300 transition hover:bg-stone-100 hover:text-stone-900"
                  aria-label="이미지 교체"
                  title="이미지 교체"
                >
                  <svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  <input type="file" accept="image/*" class="sr-only" @change="handleImageUpload($event, node)" />
                </label>
              </template>
              <template v-else>
                <label
                  class="flex h-11 w-11 cursor-pointer items-center justify-center overflow-hidden rounded-full ring-1 transition hover:opacity-90 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-stone-900"
                  :style="{
                    backgroundColor: PLACEHOLDER_BG_COLOR,
                    color: PLACEHOLDER_ICON_COLOR,
                    '--tw-ring-color': node.highlighted ? highlightColor : '#a8a29e',
                  }"
                  aria-label="이미지 업로드"
                >
                  <svg class="h-full w-full" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M9 8.2L10.1 6h3.8L15 8.2Z" fill="currentColor" />
                    <rect x="5" y="8" width="14" height="10" rx="2" fill="currentColor" />
                    <circle cx="12" cy="13" r="2.9" :fill="PLACEHOLDER_BG_COLOR" />
                    <circle cx="16.5" cy="10.2" r="0.75" :fill="PLACEHOLDER_BG_COLOR" />
                    <circle cx="12" cy="13" r="1.6" fill="currentColor" />
                  </svg>
                  <input type="file" accept="image/*" class="sr-only" @change="handleImageUpload($event, node)" />
                </label>
                <span
                  class="pointer-events-none absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-stone-800 text-white shadow-xs ring-2"
                  :class="node.highlighted ? 'ring-stone-100' : 'ring-stone-50'"
                  aria-hidden="true"
                >
                  <svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M12 5v14m7-7H5" />
                  </svg>
                </span>
              </template>
            </div>

            <div class="flex items-center gap-1">
              <label
                class="target-control mr-1 inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium select-none transition-colors"
                :class="node.highlighted ? 'text-stone-900' : 'text-stone-600 hover:text-stone-900'"
              >
                <span>강조</span>
                <input
                  v-model="node.highlighted"
                  type="checkbox"
                  switch
                  role="switch"
                  class="switch-control"
                  :style="{ '--switch-accent': highlightColor }"
                />
              </label>
              <button
                type="button"
                :disabled="nIdx === 0"
                class="target-control inline-flex items-center justify-center rounded-md p-1 text-stone-600 transition hover:bg-stone-200/60 hover:text-stone-900 disabled:opacity-30 disabled:hover:bg-transparent"
                aria-label="이전으로 이동"
                @click="moveNode(nIdx, -1)"
              >
                <svg class="h-3.5 w-3.5 rotate-90 sm:rotate-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" d="m15 18-6-6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                :disabled="nIdx === row.nodes.length - 1"
                class="target-control inline-flex items-center justify-center rounded-md p-1 text-stone-600 transition hover:bg-stone-200/60 hover:text-stone-900 disabled:opacity-30 disabled:hover:bg-transparent"
                aria-label="다음으로 이동"
                @click="moveNode(nIdx, 1)"
              >
                <svg class="h-3.5 w-3.5 rotate-90 sm:rotate-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" d="m9 18 6-6-6-6" />
                </svg>
              </button>
              <button
                type="button"
                :disabled="row.nodes.length <= 1"
                class="target-control inline-flex items-center justify-center rounded-md p-1 text-stone-600 transition hover:bg-rose-100/70 hover:text-rose-700 disabled:opacity-30 disabled:hover:bg-transparent"
                aria-label="항목 삭제"
                @click="removeNode(nIdx)"
              >
                <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          <div class="space-y-1.5">
            <input
              :value="node.title"
              type="text"
              :aria-label="`항목 ${nIdx + 1} 제목`"
              placeholder="인물 또는 장르명"
              class="min-h-9 w-full rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-900 placeholder:font-normal placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-900/40"
              @input="node.title = ($event.target as HTMLInputElement).value"
            />
            <Transition name="fade-slide">
              <input
                v-if="!row.useUnifiedComment"
                :value="node.subtitle"
                type="text"
                :aria-label="`항목 ${nIdx + 1} 보조 문구`"
                placeholder="보조 문구"
                class="min-h-9 w-full rounded-lg bg-white px-2.5 py-1.5 text-xs text-stone-700 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-900/40"
                @input="node.subtitle = ($event.target as HTMLInputElement).value"
              />
            </Transition>
          </div>

          <div v-if="nIdx < row.nodes.length - 1" class="flex items-center justify-between pt-0.5">
            <span class="text-xs text-stone-600">연결선</span>
            <select
              v-model="node.connectorAfter"
              aria-label="다음 항목 연결선"
              class="target-control rounded-md bg-white px-2.5 py-1 text-xs text-stone-700 ring-1 ring-stone-300 focus:outline-none focus:ring-2 focus:ring-stone-900/40"
            >
              <option v-for="opt in connectorOverrides" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </option>
            </select>
          </div>
        </div>
      </TransitionGroup>
    </div>
  </article>
</template>
