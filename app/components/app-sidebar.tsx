import * as React from "react"
import { Link, useLocation, useSearchParams } from "react-router"
import {
  ActivityIcon,
  BookOpenTextIcon,
  Columns3Icon,
  GaugeIcon,
  GitCompareArrowsIcon,
  MoonIcon,
  SunIcon,
  TrendingUpIcon,
  UploadIcon,
} from "lucide-react"

import { NavMain, type SidebarNavItem } from "~/components/nav-main"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
} from "~/components/ui/sidebar"

export function AppSidebar({
  theme,
  onToggleTheme,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  theme: "dark" | "light"
  onToggleTheme: () => void
}) {
  const { pathname } = useLocation()
  const [searchParams] = useSearchParams()
  const isDashboard = pathname === "/" || pathname === "/dashboard"
  const activeScenario = searchParams.get("scenario") ?? "real"

  const testItems: SidebarNavItem[] = [
    {
      title: "Data Uber NYC",
      to: "/dashboard?scenario=real",
      icon: <ActivityIcon aria-hidden="true" />,
      isActive: isDashboard && activeScenario === "real",
    },
    {
      title: "Kasus terbaik",
      to: "/dashboard?scenario=best",
      icon: <GaugeIcon aria-hidden="true" />,
      isActive: isDashboard && activeScenario === "best",
    },
    {
      title: "Kasus terburuk",
      to: "/dashboard?scenario=worst",
      icon: <TrendingUpIcon aria-hidden="true" />,
      isActive: isDashboard && activeScenario === "worst",
    },
    {
      title: "Data sendiri",
      to: "/dashboard?scenario=custom",
      icon: <UploadIcon aria-hidden="true" />,
      isActive: isDashboard && activeScenario === "custom",
    },
  ]

  const learnItems: SidebarNavItem[] = [
    {
      title: "Bandingkan 3 kasus",
      to: "/compare",
      icon: <Columns3Icon aria-hidden="true" />,
      isActive: pathname === "/compare",
    },
    {
      title: "Teori dan pseudocode",
      to: "/analisis",
      icon: <BookOpenTextIcon aria-hidden="true" />,
      isActive: pathname === "/analisis",
    },
  ]

  return (
    <Sidebar collapsible="icon" aria-label="Menu navigasi utama" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="Euclidean GCD"
              render={<Link to="/" aria-label="Beranda Euclidean GCD" />}
            >
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground [&>svg]:size-4">
                <GitCompareArrowsIcon aria-hidden="true" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">Euclidean GCD</span>
                <span className="truncate text-xs text-muted-foreground">
                  Iteratif vs rekursif
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <NavMain label="Uji algoritma" items={testItems} />
        <NavMain label="Bandingkan dan pelajari" items={learnItems} />
      </SidebarContent>

      <SidebarSeparator />

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              type="button"
              onClick={onToggleTheme}
              aria-pressed={theme === "dark"}
              tooltip={
                theme === "dark" ? "Ubah ke mode terang" : "Ubah ke mode gelap"
              }
            >
              {theme === "dark" ? (
                <SunIcon aria-hidden="true" />
              ) : (
                <MoonIcon aria-hidden="true" />
              )}
              <span>{theme === "dark" ? "Mode terang" : "Mode gelap"}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}
