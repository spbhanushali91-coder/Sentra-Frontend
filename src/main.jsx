import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import './student/student.css';
import StudentDashboard from './student/StudentDashboardd.jsx';
import { loadIncidents, saveIncidents } from './api';

// Temporary preview: http://localhost:5173/?preview=student (works only in npm run dev)
const preview = import.meta.env.DEV && new URLSearchParams(window.location.search).get('preview') === 'student';

function StudentPreview() {
  const user = { id: 'u1', name: 'Asha Patil' };
  const [items, setItems] = useState(loadIncidents);
  useEffect(() => saveIncidents(items), [items]);

  const submit = (f) => {
    const id = 'SEN-2026-' + String(items.length + 1).padStart(6, '0');
    setItems([...items, {
      id,
      title: f.title.trim(),
      category: f.category,
      description: f.description.trim(),
      location: f.location.trim(),
      time: f.time,
      ongoing: f.ongoing,
      safe: f.safe,
      file: f.file,
      anon: f.anon,
      reporter: user.id,
      status: 'Pending',
      assignee: '',
      outcome: '',
      createdAt: f.date,
    }]);
    return id;
  };

  return <StudentDashboard user={user} items={items} onSubmit={submit} onSignOut={() => { window.location.href = '/'; }} />;
}

createRoot(document.getElementById('root')).render(preview ? <StudentPreview /> : <App />);