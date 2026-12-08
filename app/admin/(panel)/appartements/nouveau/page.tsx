import Link from "next/link";
import { requirePerm } from "@/lib/auth";
import { query } from "@/lib/db";
import ApartmentForm from "@/components/ApartmentForm";

export default async function NewApartment() {
  await requirePerm("apartments.manage");
  const buildings = await query(`SELECT b.id, b.name, p.name AS property FROM buildings b JOIN properties p ON p.id = b.property_id ORDER BY p.name, b.name`);
  return (
    <>
      <div className="breadcrumb"><Link href="/admin/appartements">Appartements</Link></div>
      <h1>Nouvel appartement</h1>
      {buildings.length === 0
        ? <div className="alert alert-warn">Créez d'abord une résidence dans <Link href="/admin/residences">Résidences</Link>.</div>
        : <><p className="muted">Les photos s'ajoutent juste après la création.</p><ApartmentForm buildings={buildings} /></>}
    </>
  );
}
