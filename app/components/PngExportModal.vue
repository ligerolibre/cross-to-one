<script setup lang="ts">
export interface PngExportResult {
  url: string
  dataUrl: string
  filename: string
  isInAppBrowser: boolean
}

const props = defineProps<{
  exportResult: PngExportResult | null
}>()

const emit = defineEmits<{
  close: []
}>()

const dialogRef = ref<HTMLDialogElement | null>(null)
const { openDialog, closeTopLayer, requestClose, handleDialogClose } = useDialogTopLayer(
  dialogRef,
  () => emit('close'),
)

watch(
  () => props.exportResult,
  async (nextResult) => {
    const dialog = dialogRef.value
    if (!dialog) return

    if (nextResult) {
      openDialog()
    } else if (dialog.open) {
      await closeTopLayer(dialog)
    }
  },
)
</script>

<template>
  <dialog
    ref="dialogRef"
    closedby="any"
    aria-labelledby="png-export-modal-title"
    class="m-auto w-[92vw] max-w-lg rounded-2xl border-0 bg-white p-0 text-stone-900 shadow-xl"
    @close="handleDialogClose"
  >
    <div class="p-5">
      <div class="mb-3 flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h1 id="png-export-modal-title" class="text-sm font-bold text-stone-900">
            {{ exportResult?.isInAppBrowser ? '이미지가 생성되었습니다.' : '다운로드되었습니다.' }}
          </h1>
          <p class="mt-1 text-xs leading-relaxed text-stone-600">
            {{
              exportResult?.isInAppBrowser
                ? '인앱브라우저에서는 자동 저장이 제한될 수 있습니다. 아래 이미지를 꾹 눌러 저장해주세요.'
                : '다운로드가 안 될 경우 아래 이미지를 꾹 눌러 저장해주세요.'
            }}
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

      <InAppBrowserNotice v-if="exportResult?.isInAppBrowser" class="mb-4" />

      <div
        v-if="exportResult"
        class="mb-4 max-h-[60dvh] overflow-auto rounded-xl bg-stone-100 p-2 ring-1 ring-stone-200"
      >
        <img
          :src="exportResult.dataUrl"
          alt="생성된 계보 이미지"
          class="mx-auto block h-auto w-full rounded-lg"
        />
      </div>

      <div class="flex items-center justify-end gap-2">
        <a
          v-if="exportResult && !exportResult.isInAppBrowser"
          :href="exportResult.url"
          :download="exportResult.filename"
          class="target-control inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-100 hover:text-stone-900"
        >
          다시 다운로드
        </a>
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
