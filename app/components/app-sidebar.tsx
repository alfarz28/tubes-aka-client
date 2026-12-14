import * as React from "react"
import { Link, useLocation, useSearchParams } from "react-router"
import {
  ActivityIcon,
  BookOpenTextIcon,
  BracesIcon,
  Columns3Icon,
  DatabaseIcon,
  FileSpreadsheetIcon,
  GaugeIcon,
  GitCompareArrowsIcon,
  MapPinIcon,
  MoonIcon,
  SlidersHorizontalIcon,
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
  const activeMode = searchParams.get("mode")
  const activeSizes = searchParams.get("sizes")

  const scenarioItems: SidebarNavItem[] = [
    {
      title: "Data Asli (Uber NYC)",
      to: "/dashboard?scenario=real",
      icon: <ActivityIcon aria-hidden="true" />,
      isActive:
        isDashboard &&
        activeScenario === "real" &&
        activeSizes !== "1000,10000,50000,100000,all",
    },
    {
      title: "Kasus Terbaik (Best)",
      to: "/dashboard?scenario=best",
      icon: <GaugeIcon aria-hidden="true" />,
      isActive: isDashboard && activeScenario === "best",
    },
    {
      title: "Kasus Terburuk (Worst)",
      to: "/dashboard?scenario=worst",
      icon: <TrendingUpIcon aria-hidden="true" />,
      isActive: isDashboard && activeScenario === "worst",
    },
    {
      title: "Data Sendiri",
      to: "/dashboard?scenario=custom",
      icon: <SlidersHorizontalIcon aria-hidden="true" />,
      isActive: isDashboard && activeScenario === "custom" && !activeMode,
    },
  ]

  const analysisItems: SidebarNavItem[] = [
    {
      title: "Bandingkan 3 Skenario",
      to: "/compare",
      icon: <Columns3Icon aria-hidden="true" />,
      isActive: pathname === "/compare",
    },
    {
      title: "Analisis & Pseudocode",
      to: "/analisis",
      icon: <BookOpenTextIcon aria-hidden="true" />,
      isActive: pathname === "/analisis",
    },
  ]

  const shortcutItems: SidebarNavItem[] = [
    {
      title: "Uji Seluruh Dataset",
      to: "/dashboard?scenario=real&sizes=1000,10000,50000,100000,all&sample_limit=5",
      icon: <DatabaseIcon aria-hidden="true" />,
      isActive:
        isDashboard &&
        activeScenario === "real" &&
        activeSizes === "1000,10000,50000,100000,all",
    },
    {
      title: "Unggah File CSV",
      to: "/dashboard?scenario=custom&mode=upload",
      icon: <UploadIcon aria-hidden="true" />,
      isActive:
        isDashboard && activeScenario === "custom" && activeMode === "upload",
    },
    {
      title: "Input Pasangan Jarak",
      to: "/dashboard?scenario=custom&mode=pairs",
      icon: <BracesIcon aria-hidden="true" />,
      isActive:
        isDashboard && activeScenario === "custom" && activeMode === "pairs",
    },
    {
      title: "Input Titik Koordinat",
      to: "/dashboard?scenario=custom&mode=coords",
      icon: <MapPinIcon aria-hidden="true" />,
      isActive:
        isDashboard && activeScenario === "custom" && activeMode === "coords",
    },
    {
      title: "Dataset CSV Bawaan",
      to: "/dashboard?scenario=custom&mode=file",
      icon: <FileSpreadsheetIcon aria-hidden="true" />,
      isActive:
        isDashboard && activeScenario === "custom" && activeMode === "file",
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
                  Analisis Kompleksitas
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <NavMain label="Skenario Pengujian" items={scenarioItems} />
        <NavMain label="Perbandingan & Teori" items={analysisItems} />
        <NavMain label="Jalan Pintas" items={shortcutItems} />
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
              <span>{theme === "dark" ? "Mode Terang" : "Mode Gelap"}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}
