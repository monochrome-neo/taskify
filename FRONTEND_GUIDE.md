# Frontend Architecture Guide

This document explains how the frontend works.

## Project Structure

```
frontend/
├── src/
│   ├── main.tsx          # Entry point
│   ├── App.tsx           # Routes configuration
│   ├── index.css        # Global styles
│   ├── context/
│   │   └── AuthContext.tsx    # Auth state management
│   ├── services/
│   │   └── api.ts       # API client setup
│   ├── pages/
│   │   ├── LoginPage.tsx
│   │   ├── RegisterPage.tsx
│   │   └── DashboardPage.tsx
│   └── components/
│       └── ProtectedRoute.tsx
```

---

## 1. main.tsx - Entry Point

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MantineProvider } from '@mantine/core'
import { BrowserRouter } from 'react-router-dom'
import '@mantine/core/styles.css'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </MantineProvider>
  </StrictMode>,
)
```

**What it does:**
- `StrictMode`: Helps detect potential problems in development
- `MantineProvider`: Provides Mantine UI theme/styling to all components
- `BrowserRouter`: Enables client-side routing (URL changes without page reload)
- Renders the `App` component

**Key concept:** The nesting order matters. `BrowserRouter` wraps `MantineProvider` wraps your components. This ensures routing and UI styling work throughout the app.

---

## 2. App.tsx - Routes Configuration

```tsx
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import DashboardPage from './pages/DashboardPage'
import ProtectedRoute from './components/ProtectedRoute'

function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<DashboardPage />} />
        </Route>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AuthProvider>
  )
}

export default App
```

**How routing works:**
- `Routes` contains multiple `Route` definitions
- Each route has a `path` (URL) and `element` (component to render)
- `Navigate` redirects users to another route
- `ProtectedRoute` is a layout wrapper that checks if user is logged in

**Route hierarchy:**
```
/login          -> LoginPage (public)
/register       -> RegisterPage (public)
/dashboard      -> DashboardPage (protected, requires login)
/               -> redirects to /dashboard
```

**Important:** The `ProtectedRoute` wraps the Dashboard. If user is not logged in, they get redirected to `/login`.

---

## 3. AuthContext.tsx - Authentication State

This is the most important file for understanding auth flow.

```tsx
import { createContext, useContext, useState, useEffect, type ReactNode } from 'react'
import { authService } from '../services/api'

interface User {
  id: number
  email: string
  username: string
  full_name: string | null
  is_active: boolean
}

interface AuthContextType {
  user: User | null
  loading: boolean
  login: (username: string, password: string) => Promise<void>
  register: (email: string, username: string, password: string, full_name?: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // Check if user is already logged in on app start
  useEffect(() => {
    const token = localStorage.getItem('token')
    if (token) {
      authService.me()
        .then((res) => setUser(res.data))
        .catch(() => localStorage.removeItem('token'))
        .finally(() => setLoading(false))
    } else {
      setLoading(false)
    }
  }, [])

  const login = async (username: string, password: string) => {
    const res = await authService.login({ username, password })
    localStorage.setItem('token', res.data.access_token)
    const userRes = await authService.me()
    setUser(userRes.data)
  }

  const register = async (...) => {
    await authService.register(...)
    await login(username, password)  // Auto-login after register
  }

  const logout = () => {
    localStorage.removeItem('token')
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

// Hook to use auth anywhere in the app
export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
```

**Key concepts:**

1. **Context API**: React's way to share state across components without prop drilling
2. **createContext**: Creates a context container for auth data
3. **useState**: Holds `user` (null or User object) and `loading` state
4. **useEffect**: Runs on mount to check if user has valid token
5. **Provider**: Makes auth data available to all child components

**How login works:**
1. User submits credentials
2. Call `authService.login()` → POST to `/auth/login`
3. Backend returns JWT token
4. Store token in `localStorage` (browser's persistent storage)
5. Call `authService.me()` to get user details
6. Store user in state

**How protected routes work:**
- On app load, check for token in localStorage
- If token exists, verify with `/auth/me`
- If valid, set user state
- ProtectedRoute checks if `user` exists, if not redirects to login

---

## 4. api.ts - API Client

```tsx
import axios from 'axios'

const api = axios.create({
  baseURL: 'http://localhost:8000',
})

// Add token to every request automatically
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export const authService = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  me: () => api.get('/auth/me'),
}

export default api
```

**Key concepts:**

1. **axios.create**: Creates a configured axios instance
2. **baseURL**: All requests will be prefixed with this
3. **interceptors.request**: Runs before every request
4. **Authorization header**: Sends JWT token with each request

This way, you don't need to manually add the token to every API call.

---

## 5. ProtectedRoute.tsx - Route Guard

```tsx
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Center, Loader } from '@mantine/core'

export default function ProtectedRoute() {
  const { user, loading } = useAuth()

  // Show loading while checking auth
  if (loading) {
    return (
      <Center h="100vh">
        <Loader size="lg" />
      </Center>
    )
  }

  // Redirect to login if not authenticated
  if (!user) {
    return <Navigate to="/login" replace />
  }

  // Render child routes
  return <Outlet />
}
```

**How it works:**
- Uses `Outlet` to render nested child routes
- Checks `loading` state first (to avoid flash of login page)
- Checks `user` - if null, redirects to `/login`

---

## 6. LoginPage.tsx - Login Form

```tsx
import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Container, Paper, Title, TextInput, PasswordInput, Button, Text, Stack } from '@mantine/core'
import { useAuth } from '../context/AuthContext'

export default function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const { login } = useAuth()  // Get login function from context
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      await login(username, password)  // Call login from context
      navigate('/dashboard')  // Redirect after login
    } catch {
      setError('Invalid username or password')
    }
  }

  return (
    <Container size={420} my={40}>
      <Title ta="center">Welcome back</Title>
      <Paper withBorder shadow="md" p={30} mt={30} radius="md">
        <form onSubmit={handleSubmit}>
          <Stack>
            <TextInput
              label="Username"
              placeholder="Your username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            <PasswordInput
              label="Password"
              placeholder="Your password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {error && <Text c="red" size="sm">{error}</Text>}
            <Button type="submit" fullWidth mt="md">
              Sign in
            </Button>
          </Stack>
        </form>
      </Paper>
    </Container>
  )
}
```

**Mantine components used:**
- `Container`: Centers content with max-width
- `Paper`: Card-like container with border/shadow
- `Title`, `Text`: Typography
- `TextInput`, `PasswordInput`: Form inputs
- `Button`: Submit button
- `Stack`: Vertical spacing between elements

**Key pattern:** `useState` for form fields, `onChange` to update state, `onSubmit` to handle form submission.

---

## Summary

| Concept | Explanation |
|---------|-------------|
| **Context API** | Global state accessible anywhere via `useContext` |
| **AuthContext** | Holds user data and provides login/logout functions |
| **axios interceptor** | Automatically adds JWT token to requests |
| **ProtectedRoute** | Redirects unauthenticated users to login |
| **Mantine** | UI component library for styling |

## Flow Diagram

```
User opens app
       │
       ▼
AuthProvider checks localStorage for token
       │
       ├── Token exists ──► Call /auth/me ──► Set user state
       │
       └── No token ──► Set loading=false, user=null
       │
       ▼
ProtectedRoute checks user state
       │
       ├── User exists ──► Show Dashboard
       │
       └── No user ──► Redirect to /login
```

---

## Next Steps

When you're ready to move to Phase 2 (Workspaces), we'll add:
- Backend: Workspace model + CRUD endpoints
- Frontend: Create/manage workspaces UI
- Relationship: Users can belong to multiple workspaces
