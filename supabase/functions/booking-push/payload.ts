export function bookingNotification(job: {title: string; body?: unknown; url: string; event: number; expiresAt?: unknown}) {
  return {
    title: job.title,
    body: typeof job.body === "string" && job.body.trim()
      ? job.body : "Abre La BARberia para consultar la cita.",
    url: job.url,
    tag: "booking-" + job.event,
    ...(typeof job.expiresAt === "string" ? {expiresAt: job.expiresAt} : {}),
  };
}

export function notificationTtl(job: {ttl?: unknown}) {
  return typeof job.ttl === "number" && Number.isFinite(job.ttl)
    ? Math.min(3600, Math.max(0, Math.floor(job.ttl))) : 3600;
}
