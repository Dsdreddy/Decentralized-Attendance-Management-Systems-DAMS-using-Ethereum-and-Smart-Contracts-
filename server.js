const express = require('express');
const { Web3 } = require('web3');
const path = require('path');
const QRCode = require('qrcode');
const app = express();
app.use(express.json());

// Connect to Ganache
const web3 = new Web3('http://localhost:7545');

// Manual ABI for just the functions we need
const manualABI = [
    {
        "inputs": [],
        "name": "openSession",
        "outputs": [],
        "stateMutability": "nonpayable",
        "type": "function"
    },
    {
        "inputs": [
            {
                "internalType": "uint256",
                "name": "_sessionId",
                "type": "uint256"
            }
        ],
        "name": "recordAttendance",
        "outputs": [],
        "stateMutability": "nonpayable",
        "type": "function"
    },
    {
        "inputs": [
            {
                "internalType": "string",
                "name": "_name",
                "type": "string"
            },
            {
                "internalType": "uint256",
                "name": "_studentId",
                "type": "uint256"
            }
        ],
        "name": "registerStudent",
        "outputs": [],
        "stateMutability": "nonpayable",
        "type": "function"
    },
    {
        "inputs": [
            {
                "internalType": "address",
                "name": "_student",
                "type": "address"
            }
        ],
        "name": "getStudentInfo",
        "outputs": [
            {
                "internalType": "string",
                "name": "",
                "type": "string"
            },
            {
                "internalType": "uint256",
                "name": "",
                "type": "uint256"
            },
            {
                "internalType": "bool",
                "name": "",
                "type": "bool"
            }
        ],
        "stateMutability": "view",
        "type": "function"
    }
];

const contractAddress = "0x15795E57dE40b42cDf42D003c71e986e0bdD7D41";
const attendanceContract = new web3.eth.Contract(manualABI, contractAddress);

// Track session count and attendance records on the server
let currentSessionId = 0;
const attendanceRecords = {}; // Simple database: { "session-1-0xaddress": true }

// API Routes

// Student registration endpoint
app.post('/register-student', async (req, res) => {
    const { name, studentId, studentAddress } = req.body;
    console.log(`Registering student: ${name} (ID: ${studentId})`);

    try {
        const result = await attendanceContract.methods.registerStudent(name, studentId).send({
            from: studentAddress, // Student registers themselves
            gas: 3000000
        });

        res.json({
            ok: true,
            message: `Student ${name} registered successfully!`,
            transactionHash: result.transactionHash,
            studentId: studentId
        });
    } catch (error) {
        console.error("Error in /register-student:", error.message);
        res.status(500).json({ ok: false, error: error.message });
    }
});

// Get student info endpoint
app.get('/student-info/:address', async (req, res) => {
    const studentAddress = req.params.address;
    
    try {
        const result = await attendanceContract.methods.getStudentInfo(studentAddress).call();
        res.json({
            ok: true,
            name: result[0],
            studentId: result[1],
            isRegistered: result[2]
        });
    } catch (error) {
        console.error("Error in /student-info:", error.message);
        res.status(500).json({ ok: false, error: error.message });
    }
});

app.post('/open-session', async (req, res) => {
    console.log("Received request to open a session");
    try {
        const accounts = await web3.eth.getAccounts();
        const teacherAccount = accounts[0];

        const result = await attendanceContract.methods.openSession().send({
            from: teacherAccount,
            gas: 3000000
        });

        // Manually increment the session count
        currentSessionId++;
        
        res.json({
            ok: true,
            message: "Session opened successfully!",
            transactionHash: result.transactionHash,
            sessionId: currentSessionId
        });
    } catch (error) {
        console.error("Error in /open-session:", error.message);
        res.status(500).json({ ok: false, error: error.message });
    }
});

app.post('/mark-attendance', async (req, res) => {
    const { sessionId } = req.body;
    console.log(`Received request to mark attendance for session ${sessionId}`);

    try {
        const accounts = await web3.eth.getAccounts();
        const studentAccount = accounts[1];

        // 1. Write to blockchain (this works perfectly)
        const result = await attendanceContract.methods.recordAttendance(sessionId).send({
            from: studentAccount,
            gas: 3000000
        });

        // 2. ALSO store in our simple server database
        const recordKey = `session-${sessionId}-${studentAccount.toLowerCase()}`;
        attendanceRecords[recordKey] = true;

        res.json({
            ok: true,
            message: `Attendance recorded for session ${sessionId}!`,
            transactionHash: result.transactionHash,
            student: studentAccount
        });
    } catch (error) {
        console.error("Error in /mark-attendance:", error.message);
        res.status(500).json({ ok: false, error: error.message });
    }
});

// SIMPLE verification endpoint (guaranteed to work)
app.get('/simple-verify', async (req, res) => {
    console.log("✅ /simple-verify endpoint was hit!");
    console.log("Query parameters:", req.query);
    
    const sessionId = req.query.sessionId;
    const studentAddress = req.query.studentAddress.toLowerCase();
    console.log(`Simple verification for ${studentAddress} in session ${sessionId}`);

    try {
        const recordKey = `session-${sessionId}-${studentAddress}`;
        const isPresent = attendanceRecords[recordKey] || false;
        
        res.json({
            ok: true,
            sessionId: sessionId,
            student: studentAddress,
            present: isPresent,
            message: isPresent ? "Attendance confirmed ✅" : "No attendance record found ❌"
        });
    } catch (error) {
        res.status(500).json({ ok: false, error: error.message });
    }
});

// Generate QR code for a session
app.get('/generate-qr/:sessionId', async (req, res) => {
    const sessionId = req.params.sessionId;
    const qrData = `attendance://session/${sessionId}`;
    
    try {
        const qrImage = await QRCode.toDataURL(qrData);
        res.json({
            ok: true,
            sessionId: sessionId,
            qrCode: qrImage
        });
    } catch (error) {
        console.error("Error in /generate-qr:", error.message);
        res.status(500).json({ ok: false, error: error.message });
    }
});

// Get attendance statistics
app.get('/attendance-stats/:sessionId', async (req, res) => {
    const sessionId = req.params.sessionId;
    
    // This would query your attendance records
    const presentCount = Object.keys(attendanceRecords).filter(key => 
        key.startsWith(`session-${sessionId}-`)).length;
    
    res.json({
        ok: true,
        sessionId: sessionId,
        presentCount: presentCount,
        totalStudents: 50 // You would get this from your registration system
    });
});

// Get all sessions summary
app.get('/sessions-summary', async (req, res) => {
    const sessions = [];
    
    for (let i = 1; i <= currentSessionId; i++) {
        const presentCount = Object.keys(attendanceRecords).filter(key => 
            key.startsWith(`session-${i}-`)).length;
        sessions.push({
            sessionId: i,
            presentCount: presentCount,
            date: new Date().toLocaleDateString() // You'd store actual dates
        });
    }
    
    res.json({ ok: true, sessions });
});

// Simple session count endpoint
app.get('/session-count', async (req, res) => {
    try {
        res.json({
            ok: true,
            sessionCount: currentSessionId
        });
    } catch (error) {
        console.error("Error in /session-count:", error.message);
        res.status(500).json({ ok: false, error: error.message });
    }
});

// Handle root URL - serve teacher page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'client', 'teacher.html'));
});

// Serve static files from client directory with absolute path
app.use(express.static(path.join(__dirname, 'client')));

// Start server
const PORT = 3000;
app.listen(PORT, () => {
    console.log(`✅ Server is running on http://localhost:${PORT}`);
    console.log(`✅ Teacher page: http://localhost:${PORT}/teacher.html`);
    console.log(`✅ Student page: http://localhost:${PORT}/student.html`);
    console.log(`✅ Registration page: http://localhost:${PORT}/register.html`);
    console.log(`✅ API endpoints are ready!`);
});