<script setup lang="ts">
import { onMounted, ref } from 'vue'
import {
  fetchAssignmentsByGroup,
  fetchStudentGroup,
  fetchTaskVersions,
  isConfigured,
} from '@/lib/api'
import { useAuthStore } from '@/stores/auth'
import type { Assignment } from '@/types/models'

const auth = useAuthStore()
const configured = isConfigured()

const assignments = ref<Assignment[]>([])
const studentGroup = ref<{ id: string; name: string } | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

// Cache task versions by id to avoid re-fetching
const taskVersionCache = ref<Map<string, { title: string; maxScore: number }>>(new Map())

async function load() {
  loading.value = true
  error.value = null
  try {
    // Determine student's group
    if (auth.user?.id) {
      const grp = await fetchStudentGroup(auth.user.id)
      studentGroup.value = grp ?? null
    }

    if (!studentGroup.value) {
      assignments.value = []
      return
    }

    const fetched = await fetchAssignmentsByGroup(studentGroup.value.id)
    assignments.value = fetched.filter((a) => a.status === 'published')

    // Load task version details for each assignment
    for (const a of assignments.value) {
      if (taskVersionCache.value.has(a.task_version_id)) continue
      const versions = await fetchTaskVersions(a.task_version_id)
      const v = versions[0]
      if (v) {
        taskVersionCache.value.set(a.task_version_id, {
          title: v.statement,
          maxScore: v.max_score,
        })
      }
    }
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить задания'
  } finally {
    loading.value = false
  }
}

function getVersionInfo(assignment: Assignment) {
  return taskVersionCache.value.get(assignment.task_version_id) ?? { title: '', maxScore: 10 }
}

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="flex flex-col gap-6">
    <header class="flex items-center justify-between gap-3">
      <div>
        <h1 class="text-3xl">Мои задания</h1>
        <p class="mt-1 text-sm text-muted">
          Задания, назначенные вашей группе.
        </p>
      </div>
    </header>

    <div v-if="!configured" class="card">
      <h2 class="text-lg">Supabase не подключён</h2>
      <p class="mt-2 text-sm text-muted">
        Добавьте переменные <code class="font-mono">VITE_SUPABASE_URL</code> и
        <code class="font-mono">VITE_SUPABASE_ANON_KEY</code> в GitHub → Settings → Secrets and
        variables → Actions → Variables, затем сделайте деплой.
      </p>
    </div>

    <div v-else class="flex flex-col gap-6">
      <p v-if="error" class="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn" role="alert">
        {{ error }}
      </p>

      <div v-if="loading" class="card text-sm text-muted">Загрузка заданий…</div>

      <div v-if="!loading && !error" class="card">
        <div class="flex items-center justify-between gap-2 mb-3">
          <h2 class="text-lg">Назначенные задания</h2>
          <span v-if="studentGroup" class="tag">Группа: {{ studentGroup.name }}</span>
        </div>

        <div v-if="assignments.length === 0" class="text-sm text-muted text-center py-8">
          Для вашей группы пока нет опубликованных заданий.
        </div>

        <div v-else class="divide-y divide-line">
          <RouterLink
            v-for="a in assignments"
            :key="a.id"
            :to="{ name: 'assignment', params: { id: a.id } }"
            class="card p-4 hover:bg-accent-soft/50 transition-colors"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div>
                <h3 class="text-lg font-semibold">{{ getVersionInfo(a).title || 'Задание' }}</h3>
                <p class="text-xs text-muted">
                  {{
                    new Intl.DateTimeFormat('ru-RU', {
                      dateStyle: 'long',
                      timeStyle: 'short',
                    }).format(new Date(a.due_at || a.created_at))
                  }}
                </p>
              </div>
              <div class="flex items-center gap-2">
                <span class="tag">
                  Баллов: {{ getVersionInfo(a).maxScore }}
                </span>
                <span class="tag-warn">
                  Попытки: до {{ a.max_attempts }}
                </span>
              </div>
            </div>
            <div class="flex items-center justify-between text-xs text-muted">
              <span>Статус: опубликовано</span>
              <span class="text-accent hover:underline">Открыть →</span>
            </div>
          </RouterLink>
        </div>
      </div>
    </div>
  </div>
</template>
