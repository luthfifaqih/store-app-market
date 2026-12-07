import { cn } from '@/lib/utils'

export function DashboardCard({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <article
      className={cn(
        'shadow-custom min-w-0 rounded-lg border border-oklch(0.922 0 0) bg-oklch(1 0 0) p-4 text-oklch(0.145 0 0) dark:border-oklch(1 0 0 / 10%) dark:bg-oklch(0.205 0 0) dark:text-oklch(0.985 0 0)',
        className,
      )}
    >
      {children}
    </article>
  )
}

