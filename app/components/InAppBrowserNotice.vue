<script setup lang="ts">
import { getExternalBrowserUrl } from '~/utils/inAppBrowser'

const externalUrl = computed(() => {
  if (!import.meta.client) return null
  return getExternalBrowserUrl()
})
</script>

<template>
  <div class="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
    <p class="font-semibold">
      외부 브라우저로 열기 안내
    </p>
    <p class="mt-1 leading-relaxed text-amber-900">
      카카오톡 등 인앱브라우저에서는 파일 다운로드가 제한될 수 있습니다. 우측 메뉴(⋮ 또는 ···)에서 '다른 브라우저로 열기(Safari/Chrome)'를 선택해 주세요.
    </p>
    <a
      v-if="externalUrl"
      :href="externalUrl"
      class="target-control mt-2 inline-flex items-center justify-center rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-800"
    >
      외부 브라우저로 열기
    </a>
  </div>
</template>
