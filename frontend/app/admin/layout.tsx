import { AdminMenuProvider } from '@/components/AdminMenu';
import './menu.css';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminMenuProvider>{children}</AdminMenuProvider>;
}
