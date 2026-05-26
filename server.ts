import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { ClientEntry, User, ActivityLog, DatabaseState, DocModule, DocStatus, UserRole } from './src/types';

const app = express();
const PORT = 3000;
const DB_FILE = path.join(process.cwd(), 'db.json');

// Helper to ensure JSON paylods of reasonable size for uploaded base64 documents
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ limit: '25mb', extended: true }));

// Default Database Setup
const defaultUsers: User[] = [
  { username: 'admin', name: 'Administrator', role: 'Administrator', createdAt: new Date().toISOString() },
  { username: 'staff1', name: 'Rabiul Islam', role: 'Staff', createdAt: new Date().toISOString() },
  { username: 'staff2', name: 'Tahmid Khan', role: 'Staff', createdAt: new Date().toISOString() }
];

const passwords: Record<string, string> = {
  admin: 'admin',
  staff1: 'staff',
  staff2: 'staff'
};

const defaultClients: ClientEntry[] = [
  {
    id: 'client-1',
    serialNo: 'PPT-2026-0001',
    clientName: 'Mominul Haque',
    phone: '+8801712345678',
    email: 'mominul@example.com',
    module: 'Passport',
    status: 'Completed',
    submittedAt: '2026-05-20T10:30:00.000Z',
    updatedAt: '2026-05-24T14:15:00.000Z',
    documentNotes: 'Urgent passport renewal requested for foreign high education visa.',
    assignedStaff: 'Rabiul Islam',
    uploadedFiles: [
      {
        id: 'file-1',
        name: 'Passport_Scan_Mominul.pdf',
        dataUrl: 'data:application/pdf;base64,JVBERi0xLjQK...',
        size: '1.2 MB',
        uploadedBy: 'staff1',
        uploadedAt: '2026-05-20T11:00:00.000Z'
      }
    ],
    passportNo: 'EE0983141',
    passportType: 'Express',
    passportExpiry: '2036-05-23',
    countryOfIssue: 'Bangladesh'
  },
  {
    id: 'client-2',
    serialNo: 'NID-2026-0001',
    clientName: 'Nusrat Jahan',
    phone: '+8801811223344',
    email: 'nusrat@example.com',
    module: 'NID',
    status: 'Processing',
    submittedAt: '2026-05-25T08:15:00.000Z',
    updatedAt: '2026-05-26T02:00:00.000Z',
    documentNotes: 'New Smart NID Card application. Verified biometrics in database.',
    assignedStaff: 'Tahmid Khan',
    uploadedFiles: [],
    nidNo: '9584321045',
    fatherName: 'Mustafizur Rahman',
    motherName: 'Tahmina Begum',
    dob: '1998-04-12'
  },
  {
    id: 'client-3',
    serialNo: 'BC-2026-0001',
    clientName: 'Ayaan Ahmed',
    phone: '+8801555112233',
    email: 'ayaan.parent@example.com',
    module: 'Birth Certificate',
    status: 'Pending',
    submittedAt: '2026-05-26T05:00:00.000Z',
    updatedAt: '2026-05-26T05:00:00.000Z',
    documentNotes: 'Awaiting verified hospital counterfoil scan before final processing.',
    assignedStaff: 'Rabiul Islam',
    uploadedFiles: [],
    birthCertificateNo: '20192345678901234',
    placeOfBirth: 'Dhaka',
    dateOfRegistry: '2026-05-26'
  },
  {
    id: 'client-4',
    serialNo: 'DL-2026-0001',
    clientName: 'Sayed Anwar',
    phone: '+8801999887766',
    email: 'anwar.sayed@example.com',
    module: 'Driving License',
    status: 'Pending',
    submittedAt: '2026-05-26T01:45:00.000Z',
    updatedAt: '2026-05-26T01:45:00.000Z',
    documentNotes: 'Applying for Light Motor Vehicle Driving License.',
    assignedStaff: 'Tahmid Khan',
    uploadedFiles: [],
    licenseNo: 'DL-2026-99120',
    licenseClass: 'Light',
    licenseExpiry: '2031-05-25',
    issuingAuthority: 'BRTA Dhaka Metro'
  }
];

const defaultLogs: ActivityLog[] = [
  {
    id: 'log-1',
    timestamp: '2026-05-20T10:30:00.000Z',
    username: 'staff1',
    role: 'Staff',
    action: 'CREATE_CLIENT',
    details: 'Created Client Passport application PPT-2026-0001 (Mominul Haque)'
  },
  {
    id: 'log-2',
    timestamp: '2026-05-25T08:15:00.000Z',
    username: 'staff2',
    role: 'Staff',
    action: 'CREATE_CLIENT',
    details: 'Created Client NID application NID-2026-0001 (Nusrat Jahan)'
  }
];

// Load Database
function loadDb(): DatabaseState & { passwords: Record<string, string> } {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(data);
      return {
        clients: parsed.clients || defaultClients,
        users: parsed.users || defaultUsers,
        logs: parsed.logs || defaultLogs,
        passwords: parsed.passwords || passwords
      };
    }
  } catch (error) {
    console.error('Failed to load database. Restoring defaults.', error);
  }
  return {
    clients: defaultClients,
    users: defaultUsers,
    logs: defaultLogs,
    passwords: passwords
  };
}

// Save Database
function saveDb(data: any) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (error) {
    console.error('Failed to save to database file', error);
  }
}

// Database instance
let db = loadDb();
// Write initial file if missing
if (!fs.existsSync(DB_FILE)) {
  saveDb(db);
}

// Log action helper
function addLog(username: string, role: UserRole, action: string, details: string) {
  const newLog: ActivityLog = {
    id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    username,
    role,
    action,
    details
  };
  db.logs.unshift(newLog);
  saveDb(db);
}

// Helper to generate next Serial for a module
function generateSerial(module: DocModule): string {
  const year = new Date().getFullYear();
  let prefix = '';
  switch (module) {
    case 'NID': prefix = 'NID'; break;
    case 'Passport': prefix = 'PPT'; break;
    case 'Birth Certificate': prefix = 'BC'; break;
    case 'Driving License': prefix = 'DL'; break;
  }
  
  // Find highest counter for this prefix and year
  const searchPattern = new RegExp(`^${prefix}-${year}-(\\d{4})$`);
  let maxCount = 0;
  
  db.clients.forEach(c => {
    const match = c.serialNo.match(searchPattern);
    if (match) {
      const num = parseInt(match[1]);
      if (num > maxCount) {
        maxCount = num;
      }
    }
  });

  const nextCount = maxCount + 1;
  const countStr = nextCount.toString().padStart(4, '0');
  return `${prefix}-${year}-${countStr}`;
}

// --- API ENDPOINTS ---

// Auth Login
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  const normalizedUsername = username.trim().toLowerCase();
  const user = db.users.find(u => u.username.toLowerCase() === normalizedUsername);
  
  if (!user || db.passwords[normalizedUsername] !== password) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }
  
  // Create Log
  addLog(user.username, user.role, 'LOGIN', `User ${user.name} logged in successfully`);

  res.json({ token: `simulated-jwt-${user.username}`, user });
});

// Clients List and Create
app.get('/api/clients', (req, res) => {
  res.json(db.clients);
});

app.post('/api/clients', (req, res) => {
  const { 
    clientName, phone, email, module, documentNotes, assignedStaff, 
    nidNo, fatherName, motherName, dob,
    passportNo, passportType, passportExpiry, countryOfIssue,
    birthCertificateNo, placeOfBirth, dateOfRegistry,
    licenseNo, licenseClass, licenseExpiry, issuingAuthority,
    operatorUsername, operatorRole
  } = req.body;

  if (!clientName || !phone || !module) {
    return res.status(400).json({ error: 'Client Name, Phone, and Module are required' });
  }

  const serialNo = generateSerial(module as DocModule);
  const now = new Date().toISOString();

  const newClient: ClientEntry = {
    id: `client-${Date.now()}`,
    serialNo,
    clientName,
    phone,
    email: email || '',
    module: module as DocModule,
    status: 'Pending',
    submittedAt: now,
    updatedAt: now,
    documentNotes: documentNotes || '',
    assignedStaff: assignedStaff || 'Unassigned',
    uploadedFiles: [],
    
    // Extra fields
    ...(module === 'NID' ? { nidNo, fatherName, motherName, dob } : {}),
    ...(module === 'Passport' ? { passportNo, passportType, passportExpiry, countryOfIssue } : {}),
    ...(module === 'Birth Certificate' ? { birthCertificateNo, placeOfBirth, dateOfRegistry } : {}),
    ...(module === 'Driving License' ? { licenseNo, licenseClass, licenseExpiry, issuingAuthority } : {})
  };

  db.clients.unshift(newClient);
  saveDb(db);

  addLog(
    operatorUsername || 'system', 
    operatorRole || 'Staff', 
    'CREATE_CLIENT', 
    `Created client registration code ${serialNo} for ${clientName}`
  );

  res.status(201).json(newClient);
});

// Client Edit / Update Status
app.put('/api/clients/:id', (req, res) => {
  const { id } = req.params;
  const index = db.clients.findIndex(c => c.id === id);
  if (index === -1) {
    return res.status(404).json({ error: 'Client entry not found' });
  }

  const originalClient = db.clients[index];
  const updateData = req.body;
  const { operatorUsername, operatorRole, ...cleanData } = updateData;

  const now = new Date().toISOString();
  
  // Update client details
  const updatedClient: ClientEntry = {
    ...originalClient,
    ...cleanData,
    updatedAt: now
  };

  db.clients[index] = updatedClient;
  saveDb(db);

  let logDetails = `Updated details for ${originalClient.serialNo} (${originalClient.clientName})`;
  if (originalClient.status !== updatedClient.status) {
    logDetails += `. Status transitioned from ${originalClient.status} to ${updatedClient.status}`;
  }

  addLog(
    operatorUsername || 'system',
    operatorRole || 'Staff',
    'UPDATE_CLIENT',
    logDetails
  );

  res.json(updatedClient);
});

// Client Delete (Admin only)
app.delete('/api/clients/:id', (req, res) => {
  const { id } = req.params;
  const { operatorUsername, operatorRole } = req.body;

  if (operatorRole !== 'Administrator') {
    return res.status(403).json({ error: 'Permission denied. Administrator privileges required.' });
  }

  const index = db.clients.findIndex(c => c.id === id);
  if (index === -1) {
    return res.status(404).json({ error: 'Client entry not found' });
  }

  const deletedClient = db.clients[index];
  db.clients.splice(index, 1);
  saveDb(db);

  addLog(
    operatorUsername || 'admin',
    'Administrator',
    'DELETE_CLIENT',
    `Deleted client folder: ${deletedClient.serialNo} (${deletedClient.clientName})`
  );

  res.json({ success: true, message: 'Client entry deleted successfully' });
});

// Upload File
app.post('/api/clients/:id/upload', (req, res) => {
  const { id } = req.params;
  const { name, dataUrl, size, uploadedBy, operatorRole } = req.body;

  if (!name || !dataUrl) {
    return res.status(400).json({ error: 'Filename and file payload are required' });
  }

  const index = db.clients.findIndex(c => c.id === id);
  if (index === -1) {
    return res.status(404).json({ error: 'Client entry not found' });
  }

  const newFile = {
    id: `file-${Date.now()}`,
    name,
    dataUrl,
    size: size || 'Unknown size',
    uploadedBy: uploadedBy || 'system',
    uploadedAt: new Date().toISOString()
  };

  db.clients[index].uploadedFiles.push(newFile);
  db.clients[index].updatedAt = new Date().toISOString();
  saveDb(db);

  addLog(
    uploadedBy || 'system',
    operatorRole || 'Staff',
    'UPLOAD_DOCUMENT',
    `Uploaded document "${name}" to client registry ${db.clients[index].serialNo}`
  );

  res.status(201).json(db.clients[index]);
});

// System Backup - Export
app.get('/api/backup/export', (req, res) => {
  const dataStr = JSON.stringify(db, null, 2);
  res.setHeader('Content-disposition', `attachment; filename=document_mgmt_backup_${new Date().toISOString().slice(0,10)}.json`);
  res.setHeader('Content-type', 'application/json');
  res.write(dataStr);
  res.end();
});

// System Backup - Import
app.post('/api/backup/import', (req, res) => {
  const { backupData, operatorUsername, operatorRole } = req.body;

  if (operatorRole !== 'Administrator') {
    return res.status(403).json({ error: 'Only administrators can restore backups' });
  }

  if (!backupData || !backupData.clients || !backupData.users) {
    return res.status(400).json({ error: 'Invalid backup structure. Clients and users arrays are required.' });
  }

  db.clients = backupData.clients;
  db.users = backupData.users;
  db.logs = backupData.logs || [];
  db.passwords = backupData.passwords || db.passwords;

  saveDb(db);

  addLog(
    operatorUsername || 'admin',
    'Administrator',
    'RESTORE_BACKUP',
    `Successfully restored system database with ${db.clients.length} clients, ${db.users.length} users`
  );

  res.json({ success: true, clientsCount: db.clients.length, usersCount: db.users.length });
});

// Live Stats / Reports API
app.get('/api/reports/summary', (req, res) => {
  const clients = db.clients;
  const total = clients.length;
  
  const statusCounts = {
    Pending: clients.filter(c => c.status === 'Pending').length,
    Processing: clients.filter(c => c.status === 'Processing').length,
    Completed: clients.filter(c => c.status === 'Completed').length,
    Delivered: clients.filter(c => c.status === 'Delivered').length,
    Rejected: clients.filter(c => c.status === 'Rejected').length,
  };

  const moduleCounts = {
    NID: clients.filter(c => c.module === 'NID').length,
    Passport: clients.filter(c => c.module === 'Passport').length,
    'Birth Certificate': clients.filter(c => c.module === 'Birth Certificate').length,
    'Driving License': clients.filter(c => c.module === 'Driving License').length,
  };

  // Daily statistics for the last 7 days
  const dailyHistory: Record<string, { submitted: number, processed: number }> = {};
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    dailyHistory[dateStr] = { submitted: 0, processed: 0 };
  }

  clients.forEach(c => {
    const subDate = c.submittedAt.slice(0, 10);
    if (dailyHistory[subDate] !== undefined) {
      dailyHistory[subDate].submitted += 1;
    }
    if (c.status === 'Completed' || c.status === 'Delivered') {
      const updDate = c.updatedAt.slice(0, 10);
      if (dailyHistory[updDate] !== undefined) {
        dailyHistory[updDate].processed += 1;
      }
    }
  });

  const dailyHistoryArray = Object.keys(dailyHistory).map(date => ({
    date,
    ...dailyHistory[date]
  }));

  res.json({
    totalCount: total,
    statusCounts,
    moduleCounts,
    dailyHistory: dailyHistoryArray
  });
});

// System/Staff logs
app.get('/api/logs', (req, res) => {
  const { limit } = req.query;
  const logsCount = limit ? parseInt(limit as string) : 50;
  res.json(db.logs.slice(0, logsCount));
});

// User Management (Admin Only)
app.get('/api/users', (req, res) => {
  res.json(db.users.map(u => ({ username: u.username, name: u.name, role: u.role, createdAt: u.createdAt })));
});

app.post('/api/users', (req, res) => {
  const { username, name, role, password, operatorUsername, operatorRole } = req.body;

  if (operatorRole !== 'Administrator') {
    return res.status(403).json({ error: 'Permission denied. Administrator privileges required.' });
  }

  if (!username || !name || !role || !password) {
    return res.status(400).json({ error: 'Username, password, name and role are required' });
  }

  const normalized = username.trim().toLowerCase();
  if (db.users.some(u => u.username.toLowerCase() === normalized)) {
    return res.status(400).json({ error: 'Username already exists' });
  }

  const newUser: User = {
    username: normalized,
    name,
    role: role as UserRole,
    createdAt: new Date().toISOString()
  };

  db.users.push(newUser);
  db.passwords[normalized] = password;
  saveDb(db);

  addLog(
    operatorUsername || 'admin',
    'Administrator',
    'CREATE_USER',
    `Created new ${role} user: ${name} (${normalized})`
  );

  res.status(201).json(newUser);
});

// Update standard Vite client server middleware logic
async function bootstrap() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

bootstrap();
