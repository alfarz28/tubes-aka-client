import {
  type RouteConfig,
  index,
  layout,
  route,
} from "@react-router/dev/routes"

export default [
  layout("layout/DashboardLayout.tsx", [
    index("pages/Dashboard.tsx", { id: "home" }),
    route("dashboard", "pages/Dashboard.tsx", { id: "dashboard" }),
    route("compare", "pages/CompareScenarios.tsx"),
    route("analisis", "pages/Analysis.tsx"),
  ]),
] satisfies RouteConfig
