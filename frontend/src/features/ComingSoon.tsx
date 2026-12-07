export default function ComingSoon({ title, step }: { title: string; step: string }) {
  return (
    <div className="mx-auto max-w-[1400px]">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-fg-2">Cet écran sera construit à l'étape {step}.</p>
    </div>
  );
}
