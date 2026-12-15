<script setup lang="ts">
import type { ChartState, ConnectorStyle } from '~/types/chart'

const state = defineModel<ChartState>({ required: true })

const colorPresets = [
  { name: '페이퍼', bg: '#FBF9F6', text: '#1C1917', muted: '#57534E', conn: '#A8A29E', hl: '#C2410C' },
  { name: '스튜디오', bg: '#FFFFFF', text: '#111827', muted: '#4B5563', conn: '#9CA3AF', hl: '#0F766E' },
  { name: '차콜', bg: '#141413', text: '#F5F5F4', muted: '#A8A29E', conn: '#57534E', hl: '#E87A5D' },
  { name: '세이지', bg: '#F3F5F2', text: '#1A241E', muted: '#4A5950', conn: '#96A59B', hl: '#2D6A4F' },
]

function applyPreset(preset: (typeof colorPresets)[number]) {
  state.value.style.backgroundColor = preset.bg
  state.value.style.textColor = preset.text
  state.value.style.mutedTextColor = preset.muted
  state.value.style.connectorColor = preset.conn
  state.value.style.highlightColor = preset.hl
}

function isPresetActive(preset: (typeof colorPresets)[number]) {
  return (
    state.value.style.backgroundColor.toLowerCase() === preset.bg.toLowerCase() &&
    state.value.style.highlightColor.toLowerCase() === preset.hl.toLowerCase()
  )
}

const connectorOptions: { value: ConnectorStyle; label: string }[] = [
  { value: 'solid', label: '실선' },
  { value: 'arrow', label: '화살표' },
  { value: 'none', label: '없음' },
]

const overlapEnabled = computed(() => state.value.style.overlapNodes === true)
const pinFirstNodeToProfile = computed(() => state.value.style.pinFirstNodeToProfile === true)
const alignOverlapRight = computed(() => state.value.style.alignOverlapRight === true)
const showAdvanced = ref(false)

function toggleOverlapNodes() {
  state.value.style.overlapNodes = !overlapEnabled.value
}

function togglePinFirstNodeToProfile() {
  state.value.style.pinFirstNodeToProfile = !pinFirstNodeToProfile.value
}

function toggleAlignOverlapRight() {
  state.value.style.alignOverlapRight = !alignOverlapRight.value
}
</script>

<template>
  <section class="space-y-5 rounded-2xl bg-white p-5">
    <div class="space-y-3">
      <div>
        <label for="header-title" class="mb-1.5 block text-xs font-medium text-stone-600">
          제목
        </label>
        <textarea
          id="header-title"
          :value="state.header.title"
          rows="2"
          placeholder="우리는 어디를 건너&#10;하나가 되었는가"
          class="w-full resize-none rounded-xl bg-stone-100/80 px-3 py-2 text-sm text-stone-900 placeholder:text-stone-500 focus:bg-stone-100 focus:outline-none focus:ring-2 focus:ring-stone-900/40"
          @input="state.header.title = ($event.target as HTMLTextAreaElement).value"
        />
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label for="header-subtitle" class="mb-1.5 block text-xs font-medium text-stone-600">
            부제목
          </label>
          <input
            id="header-subtitle"
            :value="state.header.subtitle"
            type="text"
            placeholder="부제목 입력"
            class="min-h-10 w-full rounded-xl bg-stone-100/80 px-3 py-2 text-sm text-stone-900 placeholder:text-stone-500 focus:bg-stone-100 focus:outline-none focus:ring-2 focus:ring-stone-900/40"
            @input="state.header.subtitle = ($event.target as HTMLInputElement).value"
          />
        </div>

        <div>
          <label for="header-watermark" class="mb-1.5 block text-xs font-medium text-stone-600">
            출처
          </label>
          <input
            id="header-watermark"
            :value="state.header.watermark"
            type="text"
            placeholder="@handle"
            class="min-h-10 w-full rounded-xl bg-stone-100/80 px-3 py-2 text-sm text-stone-900 placeholder:text-stone-500 focus:bg-stone-100 focus:outline-none focus:ring-2 focus:ring-stone-900/40"
            @input="state.header.watermark = ($event.target as HTMLInputElement).value"
          />
        </div>
      </div>
    </div>

    <div class="space-y-3 pt-1">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <span class="text-xs font-medium text-stone-600">테마</span>
          <div class="flex items-center gap-1" role="group" aria-label="색상 테마">
            <button
              v-for="preset in colorPresets"
              :key="preset.name"
              type="button"
              :title="preset.name"
              :aria-label="preset.name"
              :aria-pressed="isPresetActive(preset)"
              class="target-control inline-flex items-center justify-center rounded-full p-1 transition hover:scale-105"
              @click="applyPreset(preset)"
            >
              <span
                class="relative block h-6 w-6 rounded-full"
                :class="isPresetActive(preset) ? 'ring-2 ring-stone-900 ring-offset-2' : 'ring-1 ring-stone-400'"
                :style="{ backgroundColor: preset.bg }"
              >
                <span
                  class="absolute right-0.5 bottom-0.5 h-2 w-2 rounded-full ring-1 ring-black/10"
                  :style="{ backgroundColor: preset.hl }"
                />
              </span>
            </button>
          </div>
        </div>

        <div class="inline-flex gap-1 rounded-xl bg-stone-100 p-0.5 text-xs" role="group" aria-label="연결선 스타일">
          <button
            v-for="opt in connectorOptions"
            :key="opt.value"
            type="button"
            :aria-pressed="state.style.connectorStyle === opt.value"
            class="target-control rounded-[10px] px-3 py-1.5 font-medium transition"
            :class="
              state.style.connectorStyle === opt.value
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-700 hover:text-stone-900'
            "
            @click="state.style.connectorStyle = opt.value"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-3 pt-0.5">
        <label class="target-control inline-flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs font-medium text-stone-700">
          <input
            v-model="state.style.backgroundColor"
            type="color"
            class="h-6 w-6 cursor-pointer appearance-none rounded-full border border-stone-300 bg-transparent p-0"
          />
          <span>배경</span>
        </label>
        <label class="target-control inline-flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs font-medium text-stone-700">
          <input
            v-model="state.style.textColor"
            type="color"
            class="h-6 w-6 cursor-pointer appearance-none rounded-full border border-stone-300 bg-transparent p-0"
          />
          <span>글자</span>
        </label>
        <label class="target-control inline-flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs font-medium text-stone-700">
          <input
            v-model="state.style.connectorColor"
            type="color"
            class="h-6 w-6 cursor-pointer appearance-none rounded-full border border-stone-300 bg-transparent p-0"
          />
          <span>연결선</span>
        </label>
        <label class="target-control inline-flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs font-medium text-stone-700">
          <input
            v-model="state.style.highlightColor"
            type="color"
            class="h-6 w-6 cursor-pointer appearance-none rounded-full border border-stone-300 bg-transparent p-0"
          />
          <span>강조</span>
        </label>

        <button
          type="button"
          role="switch"
          :aria-checked="overlapEnabled"
          class="target-control ml-auto inline-flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs font-medium text-stone-700 transition hover:text-stone-900"
          @click="toggleOverlapNodes"
        >
          <span
            class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
            :class="overlapEnabled ? 'bg-stone-900' : 'bg-stone-300'"
          >
            <span
              class="inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform"
              :class="overlapEnabled ? 'translate-x-4.5' : 'translate-x-1'"
            />
          </span>
          <span>사진 겹침</span>
        </button>
      </div>

      <div class="pt-1">
        <button
          type="button"
          :aria-expanded="showAdvanced"
          class="target-control inline-flex cursor-pointer items-center gap-1 rounded-lg px-1 py-1 text-xs font-medium text-stone-500 transition hover:text-stone-800"
          @click="showAdvanced = !showAdvanced"
        >
          <span>고급 옵션</span>
          <svg
            class="h-3.5 w-3.5 transition-transform"
            :class="showAdvanced ? 'rotate-180' : ''"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="m6 9 6 6 6-6" />
          </svg>
        </button>

        <div v-if="showAdvanced" class="mt-1.5 space-y-1.5 rounded-xl bg-stone-50 px-3 py-2">
          <button
            type="button"
            role="switch"
            :aria-checked="pinFirstNodeToProfile"
            class="target-control flex w-full cursor-pointer items-center justify-between gap-3 py-1 text-left text-xs text-stone-700"
            @click="togglePinFirstNodeToProfile"
          >
            <span>첫 항목을 프로필 앞에 고정</span>
            <span
              class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
              :class="pinFirstNodeToProfile ? 'bg-stone-900' : 'bg-stone-300'"
            >
              <span
                class="inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform"
                :class="pinFirstNodeToProfile ? 'translate-x-4.5' : 'translate-x-1'"
              />
            </span>
          </button>

          <button
            type="button"
            role="switch"
            :aria-checked="alignOverlapRight"
            class="target-control flex w-full cursor-pointer items-center justify-between gap-3 py-1 text-left text-xs text-stone-700"
            @click="toggleAlignOverlapRight"
          >
            <span>겹침 시 오른쪽 끝에 정렬</span>
            <span
              class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
              :class="alignOverlapRight ? 'bg-stone-900' : 'bg-stone-300'"
            >
              <span
                class="inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform"
                :class="alignOverlapRight ? 'translate-x-4.5' : 'translate-x-1'"
              />
            </span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
