import { getServerSession } from 'next-auth';
import { notFound } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { isAdmin } from '@/lib/permissions';
import { inventory } from '@/lib/admin-inventory';
import AdminOverview from '@/app/components/AdminOverview';

const clusters = [
    ["provider_a", "VM1", "VirtFusion", "cluster-a"],
    ["provider_b", "VM2", "VisiHost", "cluster-b"],
    ["provider_c", "VM3", "Ateex Cloud", "cluster-c"],
] as const;

export default async function Page() {
    const session = await getServerSession(authOptions);
    if (!session || !isAdmin(session.user.role)) notFound();
    return <AdminOverview clusters={clusters} initial={await inventory()} />;
}
