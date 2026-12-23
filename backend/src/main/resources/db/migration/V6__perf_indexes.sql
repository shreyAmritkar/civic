CREATE INDEX idx_complaints_citizen_created ON complaints(citizen_id, created_at DESC);
CREATE INDEX idx_complaints_dept_created ON complaints(department_id, created_at DESC);
CREATE INDEX idx_notifications_user_created ON notifications(user_id, created_at DESC);
CREATE INDEX idx_history_complaint_created ON complaint_status_history(complaint_id, created_at);