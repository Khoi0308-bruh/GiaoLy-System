<script setup lang="ts">
definePageMeta({ layout: 'default' })
useHead({ title: 'Hồ Sơ Cá Nhân – GiaoLy' })

const session = useSessionStore()
const api = useApi()

interface ChildSummary {
  id: string
  studentCode: string
  holyName?: string | null
  fullName: string
  currentClassroom?: { name: string, levelName?: string | null } | null
}

const children = ref<ChildSummary[]>([])
const loadingChildren = ref(false)
const errorChildren = ref<ApiError | null>(null)

/** Hồ sơ tài khoản lấy từ phiên đăng nhập thật (/auth/me); chỉ phụ huynh mới có danh sách con. */
const laPhuHuynh = computed(() => session.me?.role.scopeType === 'Guardian')
const chuCaiDau = computed(() => session.me?.fullName?.trim().charAt(0).toUpperCase() ?? '?')

const ngaySinh = computed(() => {
  const raw = (session.me as { dateOfBirth?: string | null } | null)?.dateOfBirth
  if (!raw) return 'Chưa cập nhật'
  const [nam, thang, ngay] = raw.slice(0, 10).split('-')
  return ngay && thang && nam ? `${ngay}/${thang}/${nam}` : raw
})

async function fetchChildren() {
  if (!laPhuHuynh.value) return
  loadingChildren.value = true
  errorChildren.value = null
  try {
    const res = await api.get<{ items?: ChildSummary[], data?: ChildSummary[] } | ChildSummary[]>('/portal/children')
    children.value = Array.isArray(res) ? res : (res.items ?? res.data ?? [])
  } catch (e) {
    errorChildren.value = e as ApiError
  } finally {
    loadingChildren.value = false
  }
}

onMounted(fetchChildren)
</script>

<template>
  <div class="space-y-6 pb-12">
    <!-- Thẻ hồ sơ tài khoản -->
    <div class="relative glass-card overflow-hidden">
      <div class="h-40 w-full tntt-banner" />

      <div class="px-6 sm:px-10 pb-8">
        <div class="flex flex-col sm:flex-row sm:items-end gap-6 -mt-16 relative z-10">
          <div class="relative w-32 h-32 shrink-0">
            <img
              v-if="session.me?.avatarUrl"
              :src="session.me.avatarUrl"
              alt="Ảnh đại diện"
              class="w-full h-full object-cover rounded-full border-4 border-white dark:border-stone-900 shadow-lg bg-stone-100"
            >
            <div
              v-else
              class="w-full h-full rounded-full border-4 border-white dark:border-stone-900 shadow-lg bg-[#1D3A73] text-[#ECC367] flex items-center justify-center text-5xl font-black"
            >
              {{ chuCaiDau }}
            </div>
          </div>

          <div class="flex-1 space-y-1 sm:mb-2">
            <div class="flex flex-wrap items-center gap-3">
              <h1 class="text-3xl font-extrabold text-stone-900 dark:text-white">
                {{ session.me?.fullName || 'Đang tải hồ sơ…' }}
              </h1>
              <UBadge
                v-if="session.me"
                color="primary"
                variant="subtle"
              >
                {{ session.me.role.name }}
              </UBadge>
            </div>
            <p class="text-stone-600 dark:text-stone-300 font-medium">
              Tài khoản: <span class="font-mono">{{ session.me?.userName }}</span>
            </p>
          </div>
        </div>
      </div>
    </div>

    <!-- Thông tin tài khoản -->
    <div class="glass-card p-6 space-y-6 border border-stone-200/50 dark:border-stone-700/50">
      <h2 class="text-xl font-bold text-stone-800 dark:text-white border-b border-stone-100 dark:border-stone-800 pb-3">
        Thông Tin Tài Khoản
      </h2>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-y-4 gap-x-8">
        <div>
          <p class="text-sm font-semibold text-stone-500 uppercase tracking-wider mb-1">
            Tên đăng nhập
          </p>
          <p class="font-medium text-stone-900 dark:text-stone-100 font-mono">
            {{ session.me?.userName || '—' }}
          </p>
        </div>
        <div>
          <p class="text-sm font-semibold text-stone-500 uppercase tracking-wider mb-1">
            Email
          </p>
          <p class="font-medium text-stone-900 dark:text-stone-100">
            {{ session.me?.email || 'Chưa cập nhật' }}
          </p>
        </div>
        <div>
          <p class="text-sm font-semibold text-stone-500 uppercase tracking-wider mb-1">
            Điện thoại
          </p>
          <p class="font-medium text-stone-900 dark:text-stone-100">
            {{ session.me?.phoneNumber || 'Chưa cập nhật' }}
          </p>
        </div>
        <div>
          <p class="text-sm font-semibold text-stone-500 uppercase tracking-wider mb-1">
            Ngày sinh
          </p>
          <p class="font-medium text-stone-900 dark:text-stone-100">
            {{ ngaySinh }}
          </p>
        </div>
        <div>
          <p class="text-sm font-semibold text-stone-500 uppercase tracking-wider mb-1">
            Vai trò
          </p>
          <p class="font-medium text-stone-900 dark:text-stone-100">
            {{ session.me?.role.name || '—' }}
          </p>
        </div>
        <div>
          <p class="text-sm font-semibold text-stone-500 uppercase tracking-wider mb-1">
            Ngành / Lớp phụ trách
          </p>
          <p class="font-medium text-stone-900 dark:text-stone-100">
            <span v-if="session.me?.branch">Ngành {{ session.me.branch.name }}</span>
            <span v-if="session.me?.classRooms?.length">
              {{ session.me.branch ? ' • ' : '' }}{{ session.me.classRooms.map(c => c.name).join(', ') }}
            </span>
            <span v-if="!session.me?.branch && !session.me?.classRooms?.length">—</span>
          </p>
        </div>
      </div>
    </div>

    <!-- Con đã liên kết (chỉ phụ huynh) -->
    <div
      v-if="laPhuHuynh"
      class="glass-card p-6 space-y-4 border border-stone-200/50 dark:border-stone-700/50"
    >
      <div class="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-3">
        <h2 class="text-xl font-bold text-stone-800 dark:text-white">
          Hồ Sơ Các Con Đã Liên Kết
        </h2>
        <UButton
          to="/phu-huynh"
          size="xs"
          variant="ghost"
          icon="i-heroicons-arrow-right"
          trailing
        >
          Cổng phụ huynh
        </UButton>
      </div>

      <p v-if="loadingChildren" class="text-sm text-stone-500">
        Đang tải hồ sơ các con…
      </p>
      <ErrorState v-else-if="errorChildren" :error="errorChildren" />
      <p v-else-if="children.length === 0" class="text-sm text-stone-600 dark:text-stone-300">
        Tài khoản chưa được liên kết với hồ sơ đoàn sinh nào. Vui lòng liên hệ Giáo lý viên chủ nhiệm
        hoặc Ban Quản trị giáo xứ để được hỗ trợ liên kết.
      </p>
      <ul v-else class="divide-y divide-stone-100 dark:divide-stone-800">
        <li
          v-for="child in children"
          :key="child.id"
          class="py-3 flex flex-wrap items-center justify-between gap-2"
        >
          <div>
            <p class="font-semibold text-stone-900 dark:text-stone-100">
              <span v-if="child.holyName" class="text-[#A8812A]">{{ child.holyName }} </span>{{ child.fullName }}
            </p>
            <p class="text-xs text-stone-500">
              Mã: <span class="font-mono">{{ child.studentCode }}</span>
              <span v-if="child.currentClassroom?.name"> • Lớp {{ child.currentClassroom.name }}</span>
            </p>
          </div>
          <UButton
            :to="`/phu-huynh/${child.id}`"
            size="xs"
            variant="soft"
            icon="i-heroicons-document-text"
          >
            Sổ điểm & chứng chỉ
          </UButton>
        </li>
      </ul>
    </div>
  </div>
</template>
