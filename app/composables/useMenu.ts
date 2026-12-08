import { computed } from 'vue'
import type { NavigationMenuItem } from '#ui/types'
import { usePermisosStore } from '~/stores/permisos.store'

const CONFIG_ROOT = '/configuracion'
const FALLBACK_ICON = 'i-lucide-layout-dashboard'

/**
 * Orden visual de las pantallas, espejo del seed del backend
 * (`src/database/seeds/data/inicio.ts`). El JWT de permisos no incluye
 * `order`, así que el orden se conserva aquí.
 */
const SCREEN_ORDER: Record<string, number> = {
  '/finanzas': 10,
  '/dashboard': 20,
  '/transacciones': 30,
  '/presupuestos': 40,
  '/presupuestos/[id]': 41,
  '/presupuestos/calendario': 42,
  '/cuentas': 50,
  '/categorias': 60,
  '/metas-ahorro': 70,
  '/deudas': 80,
  '/reportes': 90,
  '/reportes/analiticas': 91,
  '/reportes/presupuestos': 92,
  '/reportes/negocio': 93,
  '/reportes/resultados': 94,
  '/ordenes': 100,
  '/ventas': 110,
  '/compras': 120,
  '/inventario': 130,
  '/productos': 131,
  '/insumos': 132,
  '/proveedores': 133,
  '/produccion': 134,
  '/configuracion': 200,
  '/configuracion/usuarios': 210,
  '/configuracion/roles': 220,
  '/configuracion/pantallas': 230,
  '/configuracion/permisos': 240,
  '/configuracion/notificaciones': 250,
}

/**
 * Módulos cuya pantalla raíz tiene contenido propio. Se exponen como una
 * opción más dentro del submenú (el módulo en sí sigue sin ser seleccionable).
 */
const MODULE_HOME: Record<string, { label: string, icon: string }> = {
  '/reportes': { label: 'Resumen', icon: 'i-lucide-layout-dashboard' },
  '/inventario': { label: 'Inventario general', icon: 'i-lucide-boxes' },
}

function normalizePath(p: string | null | undefined): string {
  const s = (p ?? '').trim()
  return s.length > 1 && s.endsWith('/') ? s.slice(0, -1) : s
}

function screenOrder(path: string | null | undefined): number {
  return SCREEN_ORDER[normalizePath(path)] ?? 9999
}

function byScreenOrder(
  a: { path: string | null, screen: string | null },
  b: { path: string | null, screen: string | null },
): number {
  return screenOrder(a.path) - screenOrder(b.path)
    || (a.screen ?? '').localeCompare(b.screen ?? '')
}

function normalizeIcon(icon: string | null | undefined): string {
  const s = (icon ?? '').trim()
  if (!s) return FALLBACK_ICON
  return s.startsWith('i-') ? s : `i-lucide-${s}`
}

/** Ruta con segmentos dinámicos estilo Nuxt (`[id]`) o express (`:id`): no navegable. */
function isDynamicPath(path: string): boolean {
  return path.includes('[') || path.split('/').some(s => s.startsWith(':'))
}

function isConfigPath(to: string): boolean {
  return to === CONFIG_ROOT || to.startsWith(`${CONFIG_ROOT}/`)
}

export const useMenu = () => {
  const permisosStore = usePermisosStore()
  const route = useRoute()

  /**
   * Menú principal en árbol: cada módulo/pantalla padre trae en `children`
   * sus pantallas hijas (por `parentId` o por prefijo de ruta, ej.
   * `/presupuestos/calendario` bajo `/presupuestos`). Las rutas dinámicas
   * (`/presupuestos/[id]`) se excluyen porque no son navegables.
   * Cada hija se asigna solo a su ancestro más cercano para no duplicarla
   * como entrada propia. El padre con hijas es solo un agrupador: se marca
   * como `trigger` (no como enlace) para que su nombre no navegue; las
   * únicas opciones seleccionables son las hijas del submenú.
   */
  const mainNavItems = computed<NavigationMenuItem[]>(() => {
    const legibles = permisosStore.pantallas.filter(p => p?.canRead && normalizePath(p.path))
    const ids = new Set(legibles.map(p => p.screenId))

    const candidatas = legibles.filter((p) => {
      const to = normalizePath(p.path)
      if (!to || isDynamicPath(to)) return false
      // La entrada `/configuracion` sí va en el sidebar (sus hijas las
      // muestra el SubmenuSidebar, no el menú principal).
      if (isConfigPath(to) && to !== CONFIG_ROOT) return false
      return true
    })

    const potPadres = candidatas
      .filter(p => p.parentId == null || !ids.has(p.parentId))

    // Ancestro más cercano de cada candidata (null = es raíz del menú).
    const ancestorDe = (c: (typeof candidatas)[number]) => {
      const cTo = normalizePath(c.path)
      if (isConfigPath(cTo)) return null
      if (typeof c.parentId === 'number') {
        const porId = potPadres.find(p => p.screenId === c.parentId && p.screenId !== c.screenId)
        if (porId) return porId
      }
      const porRuta = potPadres
        .filter(p => p.screenId !== c.screenId && cTo.startsWith(`${normalizePath(p.path)}/`))
        .sort((a, b) => normalizePath(b.path).length - normalizePath(a.path).length)
      return porRuta[0] ?? null
    }

    const hijasDe = new Map<number, (typeof candidatas)>()
    const esHija = new Set<number>()
    for (const c of candidatas) {
      const anc = ancestorDe(c)
      if (anc) {
        esHija.add(c.screenId)
        const arr = hijasDe.get(anc.screenId) ?? []
        arr.push(c)
        hijasDe.set(anc.screenId, arr)
      }
    }

    const padres = potPadres
      .filter(p => !esHija.has(p.screenId))
      .sort(byScreenOrder)

    if (!padres.some(p => normalizePath(p.path) === CONFIG_ROOT)) {
      const hayHijasConfig = legibles.some((p) => {
        const to = normalizePath(p.path)
        return to !== CONFIG_ROOT && isConfigPath(to)
      })
      if (hayHijasConfig) {
        padres.push({
          screenId: -1,
          screen: 'Configuración',
          parentId: null,
          path: CONFIG_ROOT,
          icon: 'i-lucide-settings',
          module: 'configuracion',
          canRead: true,
          canCreate: false,
          canUpdate: false,
          canDelete: false,
        })
      }
    }

    return padres.map((padre) => {
      const padreTo = normalizePath(padre.path)

      const hijas = (hijasDe.get(padre.screenId) ?? []).sort(byScreenOrder)

      const enSeccion = route.path === padreTo || route.path.startsWith(`${padreTo}/`)

      const item: NavigationMenuItem = {
        label: padre.screen ?? '',
        icon: normalizeIcon(padre.icon),
        to: padreTo,
      }

      if (hijas.length) {
        // El módulo solo agrupa: `type: 'trigger'` lo vuelve un disparador
        // del submenú (no un enlace), así que su nombre no navega. No se
        // repite el padre entre las hijas para evitar la opción duplicada.
        item.type = 'trigger'
        item.active = enSeccion
        item.defaultOpen = enSeccion
        const home = MODULE_HOME[padreTo]
        item.children = [
          ...(home ? [{ ...home, to: padreTo, exact: true }] : []),
          ...hijas.map(h => ({
            label: h.screen ?? '',
            icon: normalizeIcon(h.icon),
            to: normalizePath(h.path),
          })),
        ]
      } else if (enSeccion) {
        item.active = true
      }

      return item
    })
  })

  return {
    mainNavItems,
    configGroups: computed(() => permisosStore.configGroups),
  }
}
