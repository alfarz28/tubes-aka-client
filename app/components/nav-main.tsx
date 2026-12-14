import * as React from "react"
import { Link } from "react-router"

import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "~/components/ui/sidebar"

export type SidebarNavItem = {
  title: string
  to: string
  icon: React.ReactNode
  isActive?: boolean
}

export function NavMain({
  label,
  items,
}: {
  label: string
  items: SidebarNavItem[]
}) {
  const { isMobile, setOpenMobile } = useSidebar()

  return (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarMenu>
        {items.map((item) => (
          <SidebarMenuItem key={item.to}>
            <SidebarMenuButton
              isActive={item.isActive}
              tooltip={item.title}
              render={
                <Link
                  to={item.to}
                  aria-current={item.isActive ? "page" : undefined}
                  aria-label={item.title}
                  onClick={() => {
                    if (isMobile) {
                      setOpenMobile(false)
                    }
                  }}
                />
              }
            >
              {item.icon}
              <span>{item.title}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  )
}
