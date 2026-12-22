export function bookingNotification(job: {title: string; body?: unknown; url: string; event: number}) {
  return {
    title: job.title,
    body: typeof job.body === "string" && job.body.trim()
      ? job.body : "Abre La BARberia para consultar la cita.",
    url: job.url,
    tag: "booking-" + job.event,
  };
}
