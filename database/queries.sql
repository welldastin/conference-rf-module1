-- 1. Добавить пользователя
INSERT INTO users (login, password_hash, full_name, phone, email) VALUES (:login, :password_hash, :full_name, :phone, :email);

-- 2. Найти пользователя для авторизации
SELECT id, login, password_hash, full_name FROM users WHERE login = :login;

-- 3. Создать заявку
INSERT INTO requests (user_id, room, start_date, payment_method) VALUES (:user_id, :room, :start_date, :payment_method);

-- 4. Показать заявки конкретного пользователя
SELECT id, room, start_date, payment_method, status FROM requests WHERE user_id = :user_id ORDER BY created_at DESC;

-- 5. Показать все заявки администратору
SELECT r.id, u.full_name, u.email, r.room, r.start_date, r.payment_method, r.status FROM requests r JOIN users u ON u.id = r.user_id ORDER BY r.created_at DESC;

-- 6. Изменить статус заявки
UPDATE requests SET status = :status WHERE id = :request_id;

-- 7. Удалить заявку
DELETE FROM requests WHERE id = :request_id AND user_id = :user_id;

-- 8. Добавить отзыв после завершения
INSERT INTO reviews (request_id, user_id, body) SELECT id, user_id, :body FROM requests WHERE id = :request_id AND user_id = :user_id AND status = 'Завершено';

-- 9. Отфильтровать заявки по статусу
SELECT id, user_id, room, start_date FROM requests WHERE status = :status ORDER BY start_date;

-- 10. Посчитать количество заявок по статусам
SELECT status, COUNT(*) AS request_count FROM requests GROUP BY status ORDER BY request_count DESC;
