import type { ReactNode } from 'react'

function Svg(props: { children: ReactNode; size?: number }) {
  const s = props.size ?? 24
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {props.children}
    </svg>
  )
}

export const IconToday = () => (
  <Svg>
    <path d="M7 3v8a2 2 0 0 0 2 2v8" />
    <path d="M5 3v6M9 3v6" />
    <path d="M17 21V3c-2 1.5-3 4-3 7s1 4 3 4" />
  </Svg>
)

export const IconProgress = () => (
  <Svg>
    <path d="M3 3v18h18" />
    <path d="M7 15l4-5 3 3 5-6" />
  </Svg>
)

export const IconInsights = () => (
  <Svg>
    <path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z" />
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
  </Svg>
)

export const IconPlan = () => (
  <Svg>
    <rect x="3" y="5" width="18" height="16" rx="3" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </Svg>
)

export const IconMore = () => (
  <Svg>
    <circle cx="5" cy="12" r="1.5" />
    <circle cx="12" cy="12" r="1.5" />
    <circle cx="19" cy="12" r="1.5" />
  </Svg>
)

export const IconPlus = () => (
  <Svg>
    <path d="M12 5v14M5 12h14" />
  </Svg>
)

export const IconSearch = () => (
  <Svg>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-4-4" />
  </Svg>
)

export const IconBarcode = () => (
  <Svg>
    <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
    <path d="M7 8v8M10 8v8M13 8v8M16 8v8" />
  </Svg>
)

export const IconLabel = () => (
  <Svg>
    <rect x="5" y="3" width="14" height="18" rx="2" />
    <path d="M8 7h8M8 11h8M8 15h5" />
  </Svg>
)

export const IconChevronLeft = () => (
  <Svg>
    <path d="M15 18l-6-6 6-6" />
  </Svg>
)

export const IconChevronRight = () => (
  <Svg>
    <path d="M9 18l6-6-6-6" />
  </Svg>
)

export const IconStar = (props: { filled?: boolean }) => (
  <svg width={22} height={22} viewBox="0 0 24 24" fill={props.filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinejoin="round">
    <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />
  </svg>
)

export const IconTrash = () => (
  <Svg size={20}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </Svg>
)

export const IconCopy = () => (
  <Svg size={20}>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
  </Svg>
)

export const IconBolt = () => (
  <Svg size={20}>
    <path d="M13 2L4 14h7l-1 8 9-12h-7z" />
  </Svg>
)

export const IconClock = () => (
  <Svg size={20}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Svg>
)

export const IconDrop = () => (
  <Svg size={20}>
    <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />
  </Svg>
)

export const IconFlame = () => (
  <Svg size={20}>
    <path d="M12 3c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-8z" />
  </Svg>
)
