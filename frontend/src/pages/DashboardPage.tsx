import { Container, Title, Button, Paper, Text } from '@mantine/core'
import { useAuth } from '../context/AuthContext'

export default function DashboardPage() {
  const { user, logout } = useAuth()

  return (
    <Container size="lg" py={40}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 30 }}>
        <Title order={2}>Dashboard</Title>
        <Button variant="outline" color="red" onClick={logout}>
          Logout
        </Button>
      </div>

      <Paper withBorder p="md">
        <Text size="lg" fw={500}>Welcome, {user?.full_name || user?.username}!</Text>
        <Text c="dimmed" mt="xs">Email: {user?.email}</Text>
        <Text c="dimmed">Username: {user?.username}</Text>
      </Paper>
    </Container>
  )
}
