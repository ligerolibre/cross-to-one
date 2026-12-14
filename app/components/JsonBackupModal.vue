<script setup lang="ts">
import { copyTextToClipboard } from '~/utils/inAppBrowser'

export interface JsonBackupResult {
  json: string
  copied: boolean
  isInAppBrowser: boolean
}

const props = defineProps<{
  backupResult: JsonBackupResult | null
}>()

const emit = defineEmits<{
  close: []
}>()

const dialogRef = ref<HTMLDialogElement | null>(null)
const copied = ref(false)
let copyFeedbackTimer: ReturnType<typeof setTimeout> | null = null

const { openDialog, closeTopLayer, requestClose, handleDialogClose } = useDialogTopLayer(
  dialogRef,
  () => emit('close'),
)

watch(
  () => props.backupResult,
  async (nextResult) => {
    const dialog = dialogRef.value
    if (!dialog) return

    if (nextResult) {
      copied.value = nextResult.copied
      openDialog()
    } else if (dialog.open) {
      await closeTopLayer(dialog)
    }
  },
)

onBeforeUnmount(() => {
  if (copyFeedbackTimer) clearTimeout(copyFeedbackTimer)
})

async function handleCopy() {
  if (!props.backupResult) return
  const ok = await copyTextToClipboard(props.backupResult.json)
  copied.value = ok
  if (ok) {
    if (copyFeedbackTimer) clearTimeout(copyFeedbackTimer)
    copyFeedbackTimer = setTimeout(() => {
      copied.value = false
    }, 2500)
  }
}
</script>

<template>
  <dialog
    ref="dialogRef"
    closedby="any"
    aria-labelledby="json-backup-modal-title"
    class="m-auto w-[92vw] max-w-lg rounded-2xl border-0 bg-white p-0 text-stone-900 shadow-xl"
    @close="handleDialogClose"
  >
    <div class="p-5">
      <div class="mb-3 flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h1 id="json-backup-modal-title" class="text-sm font-bold text-stone-900">
            {{ copied ? '백업 데이터가 클립보드에 복사되었습니다.' : 'JSON 백업 데이터' }}
          </h1>
          <p class="mt-1 text-xs leading-relaxed text-stone-600">
            파일 다운로드가 제한된 환경에서는 아래 JSON 텍스트를 복사해 메모장 등에 저장해 주세요.
          </p>
        </div>
        <button
          type="button"
          class="target-control inline-flex shrink-0 items-center justify-center rounded-lg p-1 text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
          aria-label="닫기"
          @click="requestClose"
        >
          <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <InAppBrowserNotice v-if="backupResult?.isInAppBrowser" class="mb-3" />

      <div v-if="backupResult" class="mb-4">
        <textarea
          readonly
          :value="backupResult.json"
          aria-label="백업 JSON 데이터"
          rows="6"
          class="w-full resize-none rounded-xl border border-stone-200 bg-stone-50 p-2.5 font-mono text-[11px] leading-relaxed text-stone-800 focus:border-stone-400 focus:outline-none"
          @focus="($event.target as HTMLTextAreaElement).select()"
        />
      </div>

      <div class="flex items-center justify-end gap-2">
        <button
          type="button"
          class="target-control inline-flex items-center justify-center rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-100 hover:text-stone-900"
          @click="handleCopy"
        >
          {{ copied ? '복사됨 ✓' : '클립보드에 복사' }}
        </button>
        <button
          type="button"
          autofocus
          class="target-control inline-flex items-center justify-center rounded-lg bg-stone-900 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-stone-800"
          @click="requestClose"
        >
          확인
        </button>
      </div>
    </div>
  </dialog>
</template>
