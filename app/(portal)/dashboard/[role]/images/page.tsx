import { notFound } from 'next/navigation';
import { ImageManager } from '../../../../dashboard/[role]/image-manager';

export default async function WebsiteImagesPage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (role !== 'super_admin') notFound();
  return <ImageManager/>;
}
