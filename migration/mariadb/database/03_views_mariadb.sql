-- La BARberia - MariaDB/MySQL reporting views
DROP VIEW IF EXISTS client_visit_summary;
CREATE VIEW client_visit_summary AS
SELECT
  c.id,
  c.name,
  c.phone,
  SUM(CASE WHEN b.status = 'atendido' THEN 1 ELSE 0 END) AS total_visits,
  SUM(CASE WHEN b.status = 'atendido'
            AND YEAR(b.booking_date) = YEAR(CURRENT_DATE)
            AND MONTH(b.booking_date) = MONTH(CURRENT_DATE)
           THEN 1 ELSE 0 END) AS visits_current_month,
  MAX(CASE WHEN b.status = 'atendido' THEN b.booking_date ELSE NULL END) AS last_visit,
  CAST(COALESCE(SUM(CASE WHEN b.status = 'atendido' THEN b.amount_charged ELSE 0 END),0) AS DECIMAL(12,2)) AS lifetime_revenue
FROM clients c
LEFT JOIN bookings b ON b.client_id = c.id
GROUP BY c.id, c.name, c.phone;

DROP VIEW IF EXISTS monthly_income_summary;
CREATE VIEW monthly_income_summary AS
SELECT
  CAST(DATE_FORMAT(booking_date, '%Y-%m-01') AS DATE) AS month,
  COUNT(*) AS attended_services,
  CAST(COALESCE(SUM(service_price),0) AS DECIMAL(12,2)) AS gross_services,
  CAST(COALESCE(SUM(discount),0) AS DECIMAL(12,2)) AS discounts,
  CAST(COALESCE(SUM(amount_charged),0) AS DECIMAL(12,2)) AS net_services
FROM bookings
WHERE status = 'atendido'
GROUP BY CAST(DATE_FORMAT(booking_date, '%Y-%m-01') AS DATE);

