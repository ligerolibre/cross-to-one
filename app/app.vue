<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import type { JsonBackupResult } from '~/components/JsonBackupModal.vue'
import type { PngExportResult } from '~/components/PngExportModal.vue'
import type { ChartRow, ChartState, CropTarget, ImageCropConfig } from '~/types/chart'
import { renderChartToCanvas } from '~/utils/canvasRenderer'
import { createDefaultChartState, createDefaultRow, getNextParticipantName } from '~/utils/defaultState'
import { copyTextToClipboard, isInAppBrowser, isIosDevice } from '~/utils/inAppBrowser'
import { loadChartFromStorage, saveChartToStorage, serializeChartToJson } from '~/utils/storage'

const state = ref<ChartState>(createDefaultChartState())
const previewCanvasRef = ref<HTMLCanvasElement | null>(null)
const topSentinelRef = ref<HTMLElement | null>(null)
const activeMobileTab = ref<'edit' | 'preview'>('edit')
const cropTarget = ref<CropTarget | null>(null)
const isHeaderStuck = ref(false)

const exportScale = ref<1 | 2>(1)
const isExportingPng = ref(false)
const pngExportResult = ref<PngExportResult | null>(null)
const jsonBackupResult = ref<JsonBackupResult | null>(null)
const saveStatus = ref<'idle' | 'saving' | 'saved' | 'error'>('idle')
const statusMessage = ref('')
const snackbarMessage = ref('')
const snackbarAction = ref<{ label: string; onClick: () => void } | null>(null)
const suppressListTransition = ref(false)
const rowsGroupRef = ref<ComponentPublicInstance | null>(null)
const rowsTransition = useSmoothListTransition(rowsGroupRef, () => suppressListTransition.value)

let draggedRowIndex: number | null = null
let renderTimer: ReturnType<typeof setTimeout> | null = null
let saveTimer: ReturnType<typeof setTimeout> | null = null
let statusTimer: ReturnType<typeof setTimeout> | null = null
let snackbarTimer: ReturnType<typeof setTimeout> | null = null
let headerObserver: IntersectionObserver | null = null
let isHydrated = false
let saveGeneration = 0

function showStatus(msg: string) {
  statusMessage.value = msg
  if (statusTimer) clearTimeout(statusTimer)
  statusTimer = setTimeout(() => {
    statusMessage.value = ''
  }, 3000)
}

function showSnackbar(msg: string, action?: { label: string; onClick: () => void }) {
  snackbarMessage.value = msg
  snackbarAction.value = action ?? null
  if (snackbarTimer) clearTimeout(snackbarTimer)
  snackbarTimer = setTimeout(() => {
    snackbarMessage.value = ''
    snackbarAction.value = null
  }, action ? 5500 : 3000)
}

function handleNodeAdded(row: ChartRow, nodeCount: number) {
  const isRowOverlapOn =
    row.overlapNodes === 'on' ||
    (row.overlapNodes !== 'off' && state.value.style.overlapNodes === true)

  if (nodeCount >= 8 && !isRowOverlapOn) {
    showSnackbar('항목이 많아졌어요. 사진 겹침을 켜볼까요?', {
      label: '켜기',
      onClick: () => {
        row.overlapNodes = 'on'
        snackbarMessage.value = ''
        snackbarAction.value = null
        if (snackbarTimer) clearTimeout(snackbarTimer)
      },
    })
  }
}

async function updatePreviewCanvas() {
  const canvas = previewCanvasRef.value
  if (!canvas) return
  await renderChartToCanvas(canvas, state.value, { scale: 1 })
}

async function flushSave() {
  if (!isHydrated) return
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  const generation = ++saveGeneration
  const ok = await saveChartToStorage(state.value)
  if (generation !== saveGeneration) return

  if (ok) {
    saveStatus.value = 'saved'
  } else {
    saveStatus.value = 'error'
    showSnackbar('자동 저장에 실패했습니다. JSON 백업을 권장합니다.', {
      label: '백업',
      onClick: () => {
        snackbarMessage.value = ''
        snackbarAction.value = null
        if (snackbarTimer) clearTimeout(snackbarTimer)
        exportJson()
      },
    })
  }
}

function handleVisibilityOrPageHide(event: Event) {
  if ((event.type === 'pagehide' || document.visibilityState === 'hidden') && saveTimer !== null) {
    void flushSave()
  }
}

function scheduleRenderAndSave() {
  if (renderTimer) clearTimeout(renderTimer)
  renderTimer = setTimeout(() => {
    updatePreviewCanvas()
  }, 40)

  if (!isHydrated) return
  saveStatus.value = 'saving'
  saveGeneration++
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    void flushSave()
  }, 400)
}

watch(
  state,
  () => {
    scheduleRenderAndSave()
  },
  { deep: true },
)

watch(activeMobileTab, async (tab) => {
  window.scrollTo({ top: 0, behavior: 'instant' })
  if (tab === 'preview') {
    await nextTick()
    await updatePreviewCanvas()
  }
})

async function replaceStateWithoutTransition(nextState: ChartState) {
  suppressListTransition.value = true
  state.value = nextState
  await nextTick()
  suppressListTransition.value = false
}

onMounted(async () => {
  if (topSentinelRef.value && typeof IntersectionObserver !== 'undefined') {
    headerObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry) {
          isHeaderStuck.value = !entry.isIntersecting
        }
      },
      { threshold: 0 },
    )
    headerObserver.observe(topSentinelRef.value)
  }

  const saved = await loadChartFromStorage()
  if (saved && Array.isArray(saved.rows) && saved.rows.length > 0) {
    await replaceStateWithoutTransition(saved)
  } else {
    await nextTick()
  }
  isHydrated = true
  window.addEventListener('pagehide', handleVisibilityOrPageHide)
  document.addEventListener('visibilitychange', handleVisibilityOrPageHide)
  await updatePreviewCanvas()
})

onBeforeUnmount(() => {
  headerObserver?.disconnect()
  window.removeEventListener('pagehide', handleVisibilityOrPageHide)
  document.removeEventListener('visibilitychange', handleVisibilityOrPageHide)
  if (renderTimer) clearTimeout(renderTimer)
  if (saveTimer) {
    void flushSave()
  }
  if (snackbarTimer) clearTimeout(snackbarTimer)
  if (pngExportResult.value) {
    URL.revokeObjectURL(pngExportResult.value.url)
  }
})

function addRow() {
  rowsTransition.run(() => {
    state.value.rows.push(createDefaultRow(getNextParticipantName(state.value.rows)))
  })
}

function removeRow(index: number) {
  if (state.value.rows.length <= 1) return
  rowsTransition.run(() => {
    state.value.rows.splice(index, 1)
  })
}

function moveRow(index: number, delta: -1 | 1) {
  const target = index + delta
  if (target < 0 || target >= state.value.rows.length) return
  const [item] = state.value.rows.splice(index, 1)
  if (item) {
    state.value.rows.splice(target, 0, item)
  }
}

function onRowDragStart(index: number) {
  draggedRowIndex = index
}

function onRowDragOver(_index: number) {
  // Prevent default handled in child
}

function onRowDrop(targetIndex: number) {
  if (draggedRowIndex === null || draggedRowIndex === targetIndex) {
    draggedRowIndex = null
    return
  }
  const [moved] = state.value.rows.splice(draggedRowIndex, 1)
  if (moved) {
    state.value.rows.splice(targetIndex, 0, moved)
  }
  draggedRowIndex = null
}

function handleCropSave(config: ImageCropConfig) {
  if (!cropTarget.value) return
  const row = state.value.rows.find((r) => r.id === cropTarget.value?.rowId)
  if (!row) return

  if (cropTarget.value.nodeId === null) {
    row.profileImage = config
  } else {
    const node = row.nodes.find((n) => n.id === cropTarget.value?.nodeId)
    if (node) {
      node.image = config
    }
  }
  cropTarget.value = null
}

function handleCropRemove() {
  if (!cropTarget.value) return
  const row = state.value.rows.find((r) => r.id === cropTarget.value?.rowId)
  if (!row) return

  if (cropTarget.value.nodeId === null) {
    row.profileImage = null
  } else {
    const node = row.nodes.find((n) => n.id === cropTarget.value?.nodeId)
    if (node) {
      node.image = null
    }
  }
  cropTarget.value = null
}

function cloneChartState(chartState: ChartState): ChartState {
  const raw = toRaw(chartState)
  try {
    return structuredClone(raw)
  } catch {
    return JSON.parse(JSON.stringify(raw)) as ChartState
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('이미지 변환에 실패했습니다.'))
      }
    }
    reader.onerror = () => reject(reader.error ?? new Error('이미지 변환에 실패했습니다.'))
    reader.readAsDataURL(blob)
  })
}

async function exportPng() {
  if (isExportingPng.value) return
  isExportingPng.value = true

  const offscreen = document.createElement('canvas')
  try {
    const snapshot = cloneChartState(state.value)
    const renderResult = await renderChartToCanvas(offscreen, snapshot, { scale: exportScale.value })

    const blob = await new Promise<Blob | null>((resolve) =>
      offscreen.toBlob((b) => resolve(b), 'image/png'),
    )
    if (!blob) {
      throw new Error('PNG 생성에 실패했습니다.')
    }

    if (pngExportResult.value) {
      URL.revokeObjectURL(pngExportResult.value.url)
      pngExportResult.value = null
    }

    const url = URL.createObjectURL(blob)
    const filename = `cross-to-one-${exportScale.value}x-${Date.now()}.png`
    const inApp = isInAppBrowser()
    const ios = isIosDevice()
    const manualSaveOnly = inApp || ios
    const dataUrl = manualSaveOnly ? await blobToDataUrl(blob).catch(() => undefined) : undefined

    if (!manualSaveOnly) {
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.style.display = 'none'
      document.body.appendChild(link)
      link.click()
      setTimeout(() => {
        link.remove()
      }, 0)
    }

    pngExportResult.value = { url, blob, dataUrl, filename, isInAppBrowser: inApp, isIos: ios }

    const baseStatus = manualSaveOnly ? '이미지 생성됨' : 'PNG 저장됨'
    if (renderResult.wasDownscaled) {
      showStatus(`${baseStatus} (해상도 자동 조정)`)
    } else if (renderResult.failedImagesCount > 0) {
      showStatus(`${baseStatus} (일부 이미지 로드 실패)`)
    } else {
      showStatus(baseStatus)
    }
  } catch (err) {
    console.error('[exportPng]', err)
    showStatus(err instanceof Error ? err.message : '내보내기 오류')
  } finally {
    offscreen.width = 0
    offscreen.height = 0
    isExportingPng.value = false
  }
}

function handlePngModalClose() {
  if (pngExportResult.value) {
    URL.revokeObjectURL(pngExportResult.value.url)
    pngExportResult.value = null
  }
}

async function openJsonBackupModal(
  json: string,
  inApp: boolean,
  reason: JsonBackupResult['reason'],
) {
  const copied = await copyTextToClipboard(json)
  const jsonWithoutImages = serializeChartToJson(state.value, false)
  jsonBackupResult.value = {
    json,
    jsonWithoutImages,
    copied,
    isInAppBrowser: inApp,
    reason,
  }
  showStatus(copied ? '클립보드에 JSON 복사됨' : 'JSON 백업 열림')
}

async function exportJson() {
  const inApp = isInAppBrowser()
  const supportsDownload = 'download' in HTMLAnchorElement.prototype
  const filename = `cross-to-one-${Date.now()}.json`

  let json: string
  try {
    json = serializeChartToJson(state.value, true)
  } catch {
    const stripped = serializeChartToJson(state.value, false)
    await openJsonBackupModal(stripped, inApp, 'error')
    return
  }

  if (inApp || !supportsDownload) {
    await openJsonBackupModal(json, inApp, inApp ? 'in-app' : 'unsupported')
    return
  }

  try {
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
    showStatus('JSON 저장됨')
  } catch {
    try {
      const file = new File([json], filename, { type: 'application/json' })
      if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: filename })
        showStatus('JSON 저장됨')
        return
      }
    } catch (shareErr) {
      if (shareErr instanceof DOMException && shareErr.name === 'AbortError') {
        return
      }
    }

    await openJsonBackupModal(json, inApp, 'error')
  }
}

async function importJson(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  try {
    const text = await file.text()
    const parsed = JSON.parse(text) as Partial<ChartState>
    if (!parsed || !Array.isArray(parsed.rows) || !parsed.header || !parsed.style) {
      throw new Error('올바른 JSON 파일이 아닙니다.')
    }
    await replaceStateWithoutTransition(parsed as ChartState)
    showStatus('불러오기 완료')
  } catch (err) {
    showStatus(err instanceof Error ? err.message : '불러오기 실패')
  }
}

async function resetToSample() {
  await replaceStateWithoutTransition(createDefaultChartState())
  showStatus('초기화됨')
}
</script>

<template>
  <div class="flex min-h-screen flex-col bg-stone-100 text-stone-900">
    <div ref="topSentinelRef" class="pointer-events-none -mb-px h-px w-full" aria-hidden="true" />
    <!-- Top Bar -->
    <header class="sticky-top-bar" :class="{ 'is-stuck': isHeaderStuck }">
      <div class="top-bar-surface">
        <div class="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2.5 px-4 py-3 lg:px-6">
          <div class="flex items-center gap-3">
            <h1 class="text-sm font-bold tracking-tight text-stone-900 sm:text-base">
              우리는 어디를 건너 하나가 되었는가
            </h1>
            <Transition name="fade" mode="out-in">
              <span v-if="statusMessage" key="status" role="status" aria-live="polite" class="text-xs font-medium text-stone-600">
                {{ statusMessage }}
              </span>
              <span v-else-if="saveStatus === 'saving'" key="saving" class="text-xs text-stone-600">
                저장 중
              </span>
              <span v-else-if="saveStatus === 'error'" key="save-error" role="status" class="text-xs font-medium text-amber-700">
                저장 실패
              </span>
            </Transition>
          </div>

          <div class="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end">
            <div class="flex items-center gap-1">
              <label class="target-control inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-200/70 hover:text-stone-900 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-stone-900 sm:px-2.5">
                열기
                <input type="file" accept="application/json,.json" class="sr-only" @change="importJson" />
              </label>

              <button
                type="button"
                class="target-control inline-flex items-center justify-center whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-200/70 hover:text-stone-900 sm:px-2.5"
                @click="exportJson"
              >
                백업
              </button>

              <button
                type="button"
                class="target-control inline-flex items-center justify-center whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-200/70 hover:text-stone-900 sm:px-2.5"
                @click="resetToSample"
              >
                초기화
              </button>
            </div>

            <div class="ml-auto flex shrink-0 items-center gap-1 rounded-xl bg-stone-200/80 p-0.5 sm:ml-1">
              <button
                type="button"
                :aria-pressed="exportScale === 1"
                class="target-control inline-flex items-center justify-center rounded-[10px] px-2.5 py-1 text-xs font-medium transition"
                :class="exportScale === 1 ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-700 hover:text-stone-900'"
                @click="exportScale = 1"
              >
                1x
              </button>
              <button
                type="button"
                :aria-pressed="exportScale === 2"
                class="target-control inline-flex items-center justify-center rounded-[10px] px-2.5 py-1 text-xs font-medium transition"
                :class="exportScale === 2 ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-700 hover:text-stone-900'"
                @click="exportScale = 2"
              >
                2x
              </button>
              <button
                type="button"
                :disabled="isExportingPng"
                class="target-control inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-stone-900 px-3 py-1 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50 sm:px-3.5"
                @click="exportPng"
              >
                <svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" />
                </svg>
                <span>{{ isExportingPng ? '저장 중' : 'PNG 저장' }}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Mobile Tab Switcher -->
        <div class="flex gap-1 px-4 pb-2.5 lg:hidden" role="tablist" aria-label="작업 화면 전환">
          <button
            type="button"
            role="tab"
            :aria-selected="activeMobileTab === 'edit'"
            class="target-control flex-1 rounded-xl py-2.5 text-xs font-semibold transition"
            :class="
              activeMobileTab === 'edit'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-700 hover:text-stone-900'
            "
            @click="activeMobileTab = 'edit'"
          >
            편집
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeMobileTab === 'preview'"
            class="target-control flex-1 rounded-xl py-2.5 text-xs font-semibold transition"
            :class="
              activeMobileTab === 'preview'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-700 hover:text-stone-900'
            "
            @click="activeMobileTab = 'preview'"
          >
            미리보기
          </button>
        </div>
      </div>
    </header>

    <!-- Main 2-Column Workspace -->
    <main class="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-6 px-4 pb-8 pt-2 lg:grid-cols-12 lg:px-6">
      <!-- Left: Editor -->
      <div
        class="space-y-4 lg:col-span-5"
        :class="activeMobileTab === 'edit' ? 'block' : 'hidden lg:block'"
      >
        <GlobalSettingsPanel v-model="state" />

        <div class="space-y-4">
          <TransitionGroup
            ref="rowsGroupRef"
            :css="!suppressListTransition"
            name="row-list"
            tag="div"
            class="relative flex flex-col gap-4"
            @before-leave="rowsTransition.onBeforeLeave"
          >
            <RowEditorCard
              v-for="(row, idx) in state.rows"
              :key="row.id"
              :row="row"
              :row-index="idx"
              :total-rows="state.rows.length"
              :highlight-color="state.style.highlightColor"
              :suppress-list-transition="suppressListTransition"
              @move-up="moveRow(idx, -1)"
              @move-down="moveRow(idx, 1)"
              @remove="removeRow(idx)"
              @open-crop="cropTarget = $event"
              @drag-start="onRowDragStart"
              @drag-over="onRowDragOver"
              @drop="onRowDrop"
              @limit-reached="showSnackbar"
              @node-added="handleNodeAdded(row, $event)"
            />
          </TransitionGroup>

          <button
            type="button"
            class="target-control flex w-full items-center justify-center gap-1.5 rounded-2xl bg-white/80 py-3.5 text-xs font-semibold text-stone-700 transition hover:bg-white hover:text-stone-900"
            @click="addRow"
          >
            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 5v14m7-7H5" />
            </svg>
            참여자 추가
          </button>
        </div>
      </div>

      <!-- Right: Live Canvas Preview -->
      <div
        class="lg:col-span-7"
        :class="activeMobileTab === 'preview' ? 'block' : 'hidden lg:block'"
      >
        <div class="lg:sticky lg:top-20">
          <div class="overflow-hidden rounded-2xl bg-white p-3 sm:p-4 lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-y-auto lg:overscroll-y-contain">
            <canvas
              ref="previewCanvasRef"
              class="block h-auto w-full rounded-xl"
            />
          </div>
        </div>
      </div>
    </main>

    <!-- Footer -->
    <footer class="mx-auto w-full max-w-[1600px] space-y-1 px-4 pb-8 pt-2 text-center text-xs text-stone-500 lg:px-6">
      <p>@i9bh6님의 템플릿을 참고하였습니다.</p>
      <p>
        © 2026 Seoyw ·
        <a
          href="https://github.com/ligerolibre/cross-to-one"
          target="_blank"
          rel="noopener noreferrer"
          class="underline decoration-stone-300 underline-offset-2 transition-colors hover:text-stone-700 hover:decoration-stone-500"
        >
          GitHub
        </a>
      </p>
    </footer>

    <!-- Image Crop Modal -->
    <ImageCropModal
      :target="cropTarget"
      @close="cropTarget = null"
      @save="handleCropSave"
      @remove="handleCropRemove"
    />

    <!-- PNG Export Modal -->
    <PngExportModal
      :export-result="pngExportResult"
      @close="handlePngModalClose"
    />

    <!-- JSON Backup Modal -->
    <JsonBackupModal
      :backup-result="jsonBackupResult"
      @close="jsonBackupResult = null"
    />

    <!-- Snackbar -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="translate-y-2 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="translate-y-0 opacity-100"
      leave-to-class="translate-y-2 opacity-0"
    >
      <div
        v-if="snackbarMessage"
        role="status"
        aria-live="polite"
        class="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4"
      >
        <div class="pointer-events-auto flex items-center gap-2.5 rounded-full bg-stone-900 px-4 py-2 text-xs font-medium text-white shadow-lg">
          <span>{{ snackbarMessage }}</span>
          <button
            v-if="snackbarAction"
            type="button"
            class="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-900 transition hover:bg-stone-200"
            @click="snackbarAction.onClick"
          >
            {{ snackbarAction.label }}
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>
