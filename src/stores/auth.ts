import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { User } from '@supabase/supabase-js'
import type { Profile, Role } from '@/types/models'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const profile = ref<Profile | null>(null)
  const loading = ref(true)
  const error = ref<string | null>(null)

  let initialized = false

  const role = computed<Role | null>(() => profile.value?.role ?? null)

  const isAuthenticated = computed(() => user.value !== null)

  const displayName = computed(() => {
    return profile.value?.display_name ?? user.value?.email ?? 'Пользователь'
  })

  async function loadProfile() {
    if (!supabase || !user.value) {
      profile.value = null
      return
    }
    const { data, error: profileError } = await supabase
      .from('profiles')
      .select('id, display_name, role, status')
      .eq('id', user.value.id)
      .maybeSingle<Profile>()

    if (profileError) {
      error.value = profileError.message
      profile.value = null
      return
    }
    profile.value = data
  }

  async function init() {
    if (initialized) return
    initialized = true

    if (!supabase) {
      loading.value = false
      return
    }

    try {
      const { data } = await supabase.auth.getSession()
      user.value = data.session?.user ?? null
      await loadProfile()

      supabase.auth.onAuthStateChange((_event, session) => {
        user.value = session?.user ?? null
        void loadProfile()
      })
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'Не удалось инициализировать Auth'
    } finally {
      loading.value = false
    }
  }

  function slugifyFio(fio: string): string {
    const map: Record<string, string> = {
      а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y',
      к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
      х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
    }
    return fio
      .toLowerCase()
      .trim()
      .split('')
      .map((c) => map[c] ?? c)
      .join('')
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '') || 'user'
  }

  function fioToEmail(fio: string): string {
    return `${slugifyFio(fio)}@wol.ru`
  }

  async function signIn(email: string, password: string) {
    if (!supabase) {
      error.value = 'Supabase не настроен'
      return false
    }
    error.value = null
    loading.value = true
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
    loading.value = false
    if (signInError) {
      error.value = signInError.message
      return false
    }
    return true
  }

  /** Найти профиль по ФИО (не учитывает регистр) */
  async function findProfileByFio(fio: string): Promise<Profile | null> {
    if (!supabase) return null
    const { data, error: err } = await supabase
      .from('profiles')
      .select('*')
      .ilike('display_name', fio.trim())
      .maybeSingle<Profile>()
    if (err) return null
    return data ?? null
  }

  /**
   * Зарегистрировать студента при первом входе.
   * Создаёт аккаунт в Supabase Auth, привязывает профиль к auth-users.id.
   * Если был pending-профиль (создан админом) — заменяет его на активированный.
   */
  async function registerStudentByFio(fio: string, password: string): Promise<boolean> {
    if (!supabase) {
      error.value = 'Supabase не настроен'
      return false
    }
    if (!fio || !password) {
      error.value = 'Введите ФИО и пароль'
      return false
    }

    const email = fioToEmail(fio)
    error.value = null
    loading.value = true

    // 1. Регистрируемся в Supabase Auth
    const { error: signUpError, data } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: fio } },
    })

    if (signUpError) {
      if (signUpError.message.includes('already registered')) {
        error.value = 'Пользователь с таким ФИО уже зарегистрирован. Войдите с паролем.'
      } else {
        error.value = signUpError.message
      }
      loading.value = false
      return false
    }

    const u = data.user
    if (!u) {
      error.value = 'Не удалось создать аккаунт'
      loading.value = false
      return false
    }

    // 2. Если админ создал pending-профиль — переносим его данные на auth-users.id
    const existing = await findProfileByFio(fio)
    if (existing && existing.id !== u.id && existing.status === 'pending') {
      // Переносим членство в группе на новый id
      try {
        await supabase
          .from('group_members')
          .update({ user_id: u.id })
          .eq('user_id', existing.id)
      } catch {
        // group_members может не существовать — игнорируем
      }
      // Удаляем старый pending-профиль
      await supabase.from('profiles').delete().eq('id', existing.id)
    }

    // 3. Создаём/обновляем профиль с id = auth.users.id
    const { error: upsertError } = await supabase.from('profiles').upsert({
      id: u.id,
      display_name: fio,
      role: 'student',
      status: 'active',
      created_at: new Date().toISOString(),
    })

    if (upsertError) {
      error.value = upsertError.message
      loading.value = false
      return false
    }

    // 4. Входим
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
    loading.value = false
    if (signInError) {
      error.value = 'Аккаунт создан. Войдите с паролем.'
      return false
    }
    return true
  }

  async function signOut() {
    if (supabase) {
      await supabase.auth.signOut()
    }
    user.value = null
    profile.value = null
  }

  return {
    user,
    profile,
    loading,
    error,
    isSupabaseConfigured,
    role,
    displayName,
    isAuthenticated,
    init,
    signIn,
    findProfileByFio,
    registerStudentByFio,
    signOut,
  }
})
