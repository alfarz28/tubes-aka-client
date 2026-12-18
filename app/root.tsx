import {
  isRouteErrorResponse,
  Link,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router"

import type { Route } from "./+types/root"
import "./app.css"

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="dark" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {/* Apply the saved theme before first paint; DashboardLayout uses the same key. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("tubes-aka-theme")==="light")document.documentElement.classList.remove("dark")}catch(e){}`,
          }}
        />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  )
}

export default function App() {
  return <Outlet />
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let message = "Halaman gagal dimuat"
  let details = "Muat ulang halaman. Kalau masih gagal, kembali ke beranda."
  let stack: string | undefined

  if (isRouteErrorResponse(error)) {
    message =
      error.status === 404 ? "Halaman tidak ditemukan" : "Halaman gagal dimuat"
    details =
      error.status === 404
        ? "Alamat ini tidak ada di aplikasi. Kembali ke beranda untuk mulai menguji."
        : error.statusText || details
  } else if (import.meta.env.DEV && error && error instanceof Error) {
    details = error.message
    stack = error.stack
  }

  return (
    <main className="container mx-auto p-4 pt-16">
      <h1 className="text-xl font-semibold">{message}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{details}</p>
      <Link to="/" className="mt-4 inline-block text-sm underline underline-offset-2">
        Kembali ke beranda
      </Link>
      {stack && (
        <pre className="w-full overflow-x-auto p-4">
          <code>{stack}</code>
        </pre>
      )}
    </main>
  )
}
