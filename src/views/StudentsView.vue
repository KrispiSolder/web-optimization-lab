<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  fetchStudents,
  createStudent,
  removeStudent,
  fetchGroups,
  isConfigured,
} from '@/lib/api'
import type { StudentRow } from '@/lib/api'

const configured = isConfigured()
const students = ref<StudentRow[]>([])
const groups = ref<Array<{ id: string; name: string }>>([])
const loading = ref(false)
const error = ref<string | null>(null)

const openCreate = ref(false)
const newFio = ref('')
const newGroupId = ref<string>('')

const canCreate = computed(() => !!newFio.value.trim() && !!newGroupId.value)

async function load() {
  loading.value = true
  error.value = null
  try {
    const [stds, grps] = await Promise.all([fetchStudents(), fetchGroups()])
    students.value = stds
    groups.value = grps
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить студентов'
  } finally {
    loading.value = false
  }
}

async function handleCreate() {
  if (!newFio.value.trim() || !newGroupId.value) {
    error.value = 'Укажите ФИО и группу'
    return
  }
  loading.value = true
  try {
    await createStudent({ fio: newFio.value.trim(), group_id: newGroupId.value })
    openCreate.value = false
    newFio.value = ''
    newGroupId.value = ''
    await load()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось создать студента'
  } finally {
    loading.value = false
  }
}

async function handleRemove(id: string) {
  if (!confirm('Удалить этого студента?')) return
  loading.value = true
  try {
    await removeStudent(id)
    await load()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось удалить студента'
  } finally {
    loading.value = false
  }
}

if (configured) {
  void load()
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <header class="flex items-center justify-between gap-3">
      <div>
        <h1 class="text-3xl">Студенты</h1>
        <p class="mt-1 text-sm text-muted">
          Список студентов, их группы и статус регистрации.
        </p>
      </div>
      <button
        type="button"
        class="btn btn-primary"
        @click="openCreate = true"
        :disabled="loading"
      >
        Добавить студента
      </button>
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

      <div v-if="loading" class="card text-sm text-muted">Загрузка студентов…</div>

      <div v-if="!loading && !error" class="card">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="text-left text-xs text-muted">
              <tr>
                <th class="border-b border-line py-2 pr-4">ФИО</th>
                <th class="border-b border-line py-2 pr-4">Группа</th>
                <th class="border-b border-line py-2 pr-4">Статус</th>
                <th class="border-b border-line py-2">Действия</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in students" :key="s.id" class="border-b border-line">
                <td class="border-b border-line py-2 pr-4">{{ s.display_name }}</td>
                <td class="border-b border-line py-2 pr-4">
                  <span class="tag">{{ s.group_name || '—' }}</span>
                </td>
                <td class="border-b border-line py-2 pr-4">
                  <span
                    class="tag"
                    :class="
                      s.status === 'active'
                        ? 'tag-ok'
                        : s.status === 'pending'
                        ? 'tag-warn'
                        : 'tag'
                    "
                  >
                    {{ s.status === 'active' ? 'Зарегистрирован' : 'Ожидает регистрации' }}
                  </span>
                </td>
                <td class="border-b border-line py-2">
                  <button
                    type="button"
                    class="btn text-xs text-bad hover:bg-bad/10"
                    @click="handleRemove(s.id)"
                  >
                    Удалить
                  </button>
                </td>
              </tr>
              <tr v-if="students.length === 0">
                <td colspan="4" class="py-4 text-sm text-muted text-center">
                  Студентов пока нет. Добавьте первого.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <section class="card">
        <h2 class="text-lg">По группам</h2>
        <div class="mt-3 grid gap-2 sm:grid-cols-3">
          <div
            v-for="g in groups"
            :key="g.id"
            class="p-3 rounded-md border border-line bg-surface-2 text-sm"
          >
            <p class="font-medium">{{ g.name }}</p>
            <p class="text-xs text-muted">
              {{ students.filter((s) => s.group_id === g.id).length }} студентов
            </p>
          </div>
        </div>
      </section>
    </div>

    <!-- Модалка добавления студента -->
    <div
      v-if="openCreate"
      class="fixed inset-0 z-50 flex items-center justify-center bg-bg/80 backdrop-blur-sm"
    >
      <div class="card w-full max-w-md p-6">
        <h2 class="text-lg mb-4">Новый студент</h2>
        <div class="space-y-3">
          <div>
            <label class="label" for="new-student-fio">ФИО</label>
            <input
              id="new-student-fio"
              v-model="newFio"
              class="field"
              type="text"
              placeholder="Иванов Иван"
              required
            />
          </div>
          <div>
            <label class="label" for="new-student-group">Группа</label>
            <select
              id="new-student-group"
              v-model="newGroupId"
              class="field"
              required
            >
              <option value="">Выберите группу</option>
              <option v-for="g in groups" :key="g.id" :value="g.id">{{ g.name }}</option>
            </select>
          </div>
        </div>
        <div class="flex justify-end gap-2 mt-6">
          <button type="button" class="btn" @click="openCreate = false">Отмена</button>
          <button
            type="button"
            class="btn btn-primary"
            @click="handleCreate"
            :disabled="loading || !canCreate"
          >
            Создать
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
