<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const step = ref<'fio' | 'password'>('fio')
const fio = ref('')
const password = ref('')
const submitting = ref(false)

async function handleNext() {
  if (!fio.value.trim()) {
    auth.error = 'Введите ФИО'
    return
  }
  submitting.value = true
  auth.error = null

  const existing = await auth.findProfileByFio(fio.value.trim())

  submitting.value = false

  if (!existing) {
    auth.error = 'Вы не внесены в список студентов. Обратитесь к преподавателю.'
    return
  }

  if (existing.status === 'pending') {
    // Нужно придумать пароль (первый вход)
    step.value = 'password'
    return
  }

  // Уже зарегистрирован — просим пароль
  step.value = 'password'
}

async function handleSubmit() {
  if (!password.value) {
    auth.error = 'Введите пароль'
    return
  }
  submitting.value = true
  auth.error = null

  const email = `${fio.value
    .toLowerCase()
    .trim()
    .replace(/[^а-яёa-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '') || 'user'}@wol.ru`

  let success: boolean

  // Проверяем, есть ли уже аккаунт в Auth
  const existing = await auth.findProfileByFio(fio.value.trim())
  if (existing && existing.status === 'active') {
    // Обычный вход
    success = await auth.signIn(email, password.value)
  } else {
    // Первый вход — регистрация с придуманным паролем
    success = await auth.registerStudentByFio(fio.value.trim(), password.value)
  }

  submitting.value = false

  if (success) {
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : null
    await router.push(redirect ?? { name: 'courses' })
  }
}

function backToFio() {
  step.value = 'fio'
  auth.error = null
}
</script>

<template>
  <div class="mx-auto grid max-w-4xl gap-6 py-6 lg:grid-cols-[1fr_0.9fr]">
    <div>
      <h1 class="text-3xl">Вход в систему</h1>
      <p class="mt-2 text-sm text-muted">
        Введите своё ФИО. Если вы ещё не придумывали пароль — система предложит создать его при
        первом входе. Роль и группу назначает преподаватель.
      </p>

      <!-- Этап 1: ФИО -->
      <div v-if="step === 'fio'" class="card mt-6 flex flex-col gap-4">
        <form class="flex flex-col gap-4" @submit.prevent="handleNext">
          <div>
            <label class="label" for="fio">ФИО</label>
            <input
              id="fio"
              v-model.trim="fio"
              class="field"
              type="text"
              autocomplete="name"
              required
              placeholder="Иванов Иван"
            />
          </div>

          <p v-if="auth.error" class="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn" role="alert">
            {{ auth.error }}
          </p>

          <button class="btn btn-primary" type="submit" :disabled="submitting">
            {{ submitting ? 'Ищем…' : 'Далее' }}
          </button>
        </form>
      </div>

      <!-- Этап 2: Пароль -->
      <div v-else class="card mt-6 flex flex-col gap-4">
        <div class="flex items-center gap-2 mb-2">
          <button
            type="button"
            class="btn text-xs"
            @click="backToFio"
          >
            ← Назад
          </button>
          <span class="text-xs text-muted">Введите пароль для {{ fio }}</span>
        </div>

        <form class="flex flex-col gap-4" @submit.prevent="handleSubmit">
          <div>
            <label class="label" for="password">Пароль</label>
            <input
              id="password"
              v-model="password"
              class="field"
              type="password"
              autocomplete="current-password"
              required
              minlength="6"
              placeholder="Придумайте пароль"
            />
          </div>

          <p v-if="auth.error" class="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn" role="alert">
            {{ auth.error }}
          </p>

          <button class="btn btn-primary" type="submit" :disabled="submitting">
            {{ submitting ? 'Входим…' : step === 'password' && !auth.profile ? 'Создать пароль и войти' : 'Войти' }}
          </button>
        </form>

        <p class="text-xs text-muted">
          Минимальная длина пароля — 6 символов.
        </p>
      </div>
    </div>

    <aside class="card h-fit bg-surface-2">
      <p class="mt-4 text-xs text-muted">
        Если вы не знаете своё ФИО в системе или не можете войти, обратитесь к преподавателю.
      </p>
    </aside>
  </div>
</template>
