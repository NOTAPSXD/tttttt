import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { isAdmin } from '@/lib/permissions';

export default async function AdminLayout({children}:{children:React.ReactNode}) {
    const session=await getServerSession(authOptions);
    if(!session?.user || !isAdmin(session.user.role)) redirect('/client');
    return children;
}
