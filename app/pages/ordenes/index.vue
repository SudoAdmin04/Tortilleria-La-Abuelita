<script setup lang="ts">
/**
 * Página de aterrizaje del área Órdenes.
 *
 * El sidebar agrupa Ventas y Compras bajo esta pantalla padre. Al entrar, se
 * redirige a Ventas (o a la primera opción legible si el rol no la tiene).
 */
const PARENT = '/ordenes'
const PREFERRED = '/ventas'

useHead({ title: 'Órdenes' })

const { mainNavItems } = useMenu()

const target = computed<string | null>(() => {
  const item = mainNavItems.value.find(i => i.to === PARENT)
  const children = (item?.children ?? []).filter(c => c.to && c.to !== PARENT)
  return children.find(c => c.to === PREFERRED)?.to ?? children[0]?.to ?? null
})

if (import.meta.client) {
  watch(
    target,
    (to) => {
      if (to) navigateTo(to, { replace: true })
    },
    { immediate: true }
  )
}
</script>

<template>
  <div class="flex flex-col items-center justify-center gap-2 py-16 text-center">
    <UIcon v-if="target" name="i-lucide-loader-circle" class="size-6 animate-spin text-muted" />
    <UIcon v-else name="i-lucide-shield-off" class="size-6 text-muted" />
    <p class="text-sm text-muted">
      {{ target ? 'Redirigiendo a la primera opción disponible…' : 'Sin opciones de Órdenes asignadas.' }}
    </p>
  </div>
</template>
