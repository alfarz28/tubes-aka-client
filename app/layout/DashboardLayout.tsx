import * as React from "react"
import { Link, Outlet, useLocation, useSearchParams } from "react-router"

import { AppSidebar } from "~/components/app-sidebar"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "~/components/ui/breadcrumb"
import { Separator } from "~/components/ui/separator"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "~/components/ui/sidebar"

const SCENARIO_LABELS: Record<string, string> = {
  real: "Data Asli (Uber NYC)",
  best: "Kasus Terbaik (Best)",
  worst: "Kasus Terburuk (Worst)",
  custom: "Data Sendiri",
}

const THEME_STORAGE_KEY = "tubes-aka-theme"

export default function DashboardLayout() {
  const { pathname } = useLocation()
  const [searchParams] = useSearchParams()
  const scenario = searchParams.get("scenario") ?? "real"
  const pageLabel =
    pathname === "/compare"
      ? "Bandingkan 3 Skenario"
      : pathname === "/analisis"
        ? "Analisis & Pseudocode"
        : (SCENARIO_LABELS[scenario] ?? "Pengujian")

  const [theme, setTheme] = React.useState<"dark" | "light">("dark")

  React.useEffect(() => {
    try {
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
      if (stored === "light" || stored === "dark") {
        setTheme(stored)
        document.documentElement.classList.toggle("dark", stored === "dark")
      }
    } catch {
      // Ignore storage access restrictions.
    }
  }, [])

  const toggleTheme = React.useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark"
      document.documentElement.classList.toggle("dark", next === "dark")
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next)
      } catch {
        // Ignore storage access restrictions.
      }
      return next
    })
  }, [])

  return (
    <SidebarProvider>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
      >
        Lewati ke konten utama
      </a>

      <AppSidebar theme={theme} onToggleTheme={toggleTheme} />

      <SidebarInset>
        <header className="flex h-16 shrink-0 items-center gap-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
            <Separator
              orientation="vertical"
              className="mr-2 data-vertical:h-4 data-vertical:self-auto"
            />
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem className="hidden md:block">
                  <BreadcrumbLink render={<Link to="/dashboard?scenario=real" />}>
                    Euclidean GCD
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden md:block" />
                <BreadcrumbItem>
                  <BreadcrumbPage>{pageLabel}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>
        </header>
        <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 pt-0">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
