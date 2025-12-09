// Prevent user from leaving the quiz once started
let quizStarted = false;
let quizCompleted = false;
let video;
let canvas;
let faceDetectionInterval;
let noFaceDetectedCount = 0;
const MAX_NO_FACE_COUNT = 2; // Only 6 seconds grace period - closes quickly if no face
const AUTHORIZED_EMAILS = ['22ec050@psr.edu.in', 'akalyakannan82@gmail.com']; // Authorized emails for quiz access
let userEmail = '';
let capturedFaceData = null; // Store initial face snapshot
let differentPersonCount = 0;
const MAX_DIFFERENT_PERSON_COUNT = 2; // 6 seconds to verify same person

window.addEventListener('beforeunload', function (e) {
    if (quizStarted && !quizCompleted) {
        e.preventDefault();
        e.returnValue = '';
        return '';
    }
});

// Detect when user leaves the page (tab switch, minimize, etc.)
document.addEventListener('visibilitychange', function() {
    if (document.hidden && quizStarted && !quizCompleted) {
        // User left the page - lock the quiz
        lockQuiz('You left the quiz window.');
    }
});

// Check if quiz is locked on page load
window.addEventListener('load', function() {
    if (localStorage.getItem('quizLocked') === 'true') {
        showLockedScreen();
    }
});

// Function to validate email
function validateEmail() {
    const emailInput = document.getElementById('emailInput');
    const emailError = document.getElementById('emailError');
    const enteredEmail = emailInput.value.trim().toLowerCase();
    
    // Check if entered email is in the authorized list
    const isAuthorized = AUTHORIZED_EMAILS.some(email => email.toLowerCase() === enteredEmail);
    
    if (isAuthorized) {
        userEmail = enteredEmail;
        localStorage.setItem('userEmail', userEmail);
        emailError.style.display = 'none';
        
        // Enter fullscreen mode
        enterFullscreen();
        
        // Hide login screen and show start screen
        document.getElementById('loginScreen').classList.remove('active');
        document.getElementById('startScreen').classList.add('active');
    } else {
        emailError.style.display = 'block';
        emailInput.style.borderColor = '#ef4444';
        emailInput.value = '';
        emailInput.focus();
    }
}

// Function to enter fullscreen mode
function enterFullscreen() {
    const elem = document.documentElement;
    
    if (elem.requestFullscreen) {
        elem.requestFullscreen();
    } else if (elem.webkitRequestFullscreen) { // Safari
        elem.webkitRequestFullscreen();
    } else if (elem.msRequestFullscreen) { // IE11
        elem.msRequestFullscreen();
    } else if (elem.mozRequestFullScreen) { // Firefox
        elem.mozRequestFullScreen();
    }
}

// Detect fullscreen exit and lock the quiz
document.addEventListener('fullscreenchange', function() {
    if (!document.fullscreenElement && quizStarted && !quizCompleted) {
        lockQuiz('You exited fullscreen mode.');
    }
});

document.addEventListener('webkitfullscreenchange', function() {
    if (!document.webkitFullscreenElement && quizStarted && !quizCompleted) {
        lockQuiz('You exited fullscreen mode.');
    }
});

document.addEventListener('mozfullscreenchange', function() {
    if (!document.mozFullScreenElement && quizStarted && !quizCompleted) {
        lockQuiz('You exited fullscreen mode.');
    }
});

document.addEventListener('MSFullscreenChange', function() {
    if (!document.msFullscreenElement && quizStarted && !quizCompleted) {
        lockQuiz('You exited fullscreen mode.');
    }
});

// Function to lock the quiz
function lockQuiz(reason) {
    localStorage.setItem('quizLocked', 'true');
    localStorage.setItem('lockTime', new Date().toISOString());
    localStorage.setItem('lockReason', reason);
    quizCompleted = true;
    
    // Stop face detection
    if (faceDetectionInterval) {
        clearInterval(faceDetectionInterval);
    }
    
    // Stop camera
    if (video && video.srcObject) {
        video.srcObject.getTracks().forEach(track => track.stop());
    }
    
    alert(`Quiz Locked! ${reason}`);
    window.close();
    
    document.body.innerHTML = `
        <div style="display: flex; justify-content: center; align-items: center; height: 100vh; background: linear-gradient(135deg, #1a0033 0%, #000000 100%); color: white; font-family: Arial, sans-serif; text-align: center; padding: 20px;">
            <div>
                <h1 style="font-size: 3em; margin-bottom: 20px;">🔒 Quiz Locked</h1>
                <p style="font-size: 1.5em; margin-bottom: 20px;">${reason}</p>
                <p style="font-size: 1.2em;">The quiz has been automatically closed and cannot be retaken.</p>
                <p style="font-size: 1em; margin-top: 30px; opacity: 0.8;">Contact your administrator if you believe this was an error.</p>
            </div>
        </div>
    `;
}

// Function to show locked screen
function showLockedScreen() {
    const lockTime = localStorage.getItem('lockTime');
    const lockReason = localStorage.getItem('lockReason') || 'Quiz was previously locked';
    document.body.innerHTML = `
        <div style="display: flex; justify-content: center; align-items: center; height: 100vh; background: linear-gradient(135deg, #1a0033 0%, #000000 100%); color: white; font-family: Arial, sans-serif; text-align: center; padding: 20px;">
            <div>
                <h1 style="font-size: 3em; margin-bottom: 20px;">🔒 Quiz Locked</h1>
                <p style="font-size: 1.5em; margin-bottom: 20px;">${lockReason}</p>
                <p style="font-size: 1.2em;">You cannot retake the quiz.</p>
                <p style="font-size: 0.9em; margin-top: 30px; opacity: 0.8;">Locked at: ${new Date(lockTime).toLocaleString()}</p>
                <button onclick="localStorage.clear(); location.reload();" style="margin-top: 30px; padding: 15px 30px; background: white; color: #a855f7; border: none; border-radius: 10px; font-size: 1em; cursor: pointer; font-weight: bold;">Reset (Admin Only)</button>
            </div>
        </div>
    `;
}

// Initialize camera and face detection
async function initializeFaceDetection() {
    try {
        // Create video element for camera feed
        video = document.createElement('video');
        video.setAttribute('autoplay', '');
        video.setAttribute('playsinline', '');
        video.style.position = 'fixed';
        video.style.top = '10px';
        video.style.right = '10px';
        video.style.width = '200px';
        video.style.height = '150px';
        video.style.border = '3px solid #6b46c1';
        video.style.borderRadius = '10px';
        video.style.zIndex = '1000';
        video.style.objectFit = 'cover';
        
        // Create canvas for face detection
        canvas = document.createElement('canvas');
        
        // Request camera access
        const stream = await navigator.mediaDevices.getUserMedia({ 
            video: { 
                width: { ideal: 640 },
                height: { ideal: 480 }
            } 
        });
        
        video.srcObject = stream;
        document.body.appendChild(video);
        
        // Wait for video to be ready
        await new Promise(resolve => {
            video.onloadedmetadata = () => {
                video.play();
                resolve();
            };
        });
        
        // Capture initial face for verification
        await captureFaceSnapshot();
        
        // Start face detection
        startFaceDetection();
        
    } catch (error) {
        alert('Camera access is required for this quiz. Please enable camera permissions and reload the page.');
        lockQuiz('Camera access denied.');
    }
}

// Capture initial face snapshot for identity verification
async function captureFaceSnapshot() {
    return new Promise((resolve) => {
        setTimeout(() => {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            
            // Extract face features for comparison
            capturedFaceData = extractFaceFeatures(imageData);
            
            // Show notification
            const notification = document.createElement('div');
            notification.textContent = '✓ Face Captured - Identity Verification Active';
            notification.style.position = 'fixed';
            notification.style.top = '50%';
            notification.style.left = '50%';
            notification.style.transform = 'translate(-50%, -50%)';
            notification.style.background = '#10b981';
            notification.style.color = 'white';
            notification.style.padding = '20px 40px';
            notification.style.borderRadius = '10px';
            notification.style.fontSize = '1.2em';
            notification.style.fontWeight = 'bold';
            notification.style.zIndex = '2000';
            document.body.appendChild(notification);
            
            setTimeout(() => {
                notification.remove();
                resolve();
            }, 2000);
        }, 1000); // Wait 1 second for camera to stabilize
    });
}

// Extract facial features for comparison
function extractFaceFeatures(imageData) {
    const features = {
        skinToneAverage: { r: 0, g: 0, b: 0, count: 0 },
        brightnessDistribution: new Array(10).fill(0),
        colorHistogram: { r: new Array(256).fill(0), g: new Array(256).fill(0), b: new Array(256).fill(0) },
        centerRegionData: []
    };
    
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const centerRadius = Math.min(canvas.width, canvas.height) / 3;
    
    for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
            const i = (y * canvas.width + x) * 4;
            const r = imageData.data[i];
            const g = imageData.data[i + 1];
            const b = imageData.data[i + 2];
            
            // Check if pixel is skin tone
            const isSkinTone = (
                (r > 95 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 15) ||
                (r > 80 && g > 35 && b > 15 && r > g && r > b && r - b > 15) ||
                (r > 60 && g > 30 && b > 15 && r > g && r > b && r - b > 10) ||
                (r > 40 && g > 20 && b > 10 && r > g && r > b && r - b > 5) ||
                (r > 25 && g > 15 && b > 8 && r >= g && r >= b)
            );
            
            const distFromCenter = Math.sqrt(Math.pow(x - centerX, 2) + Math.pow(y - centerY, 2));
            
            if (distFromCenter < centerRadius && isSkinTone) {
                features.skinToneAverage.r += r;
                features.skinToneAverage.g += g;
                features.skinToneAverage.b += b;
                features.skinToneAverage.count++;
            }
            
            // Brightness distribution
            const brightness = (r + g + b) / 3;
            const binIndex = Math.floor(brightness / 25.6);
            if (binIndex < 10) features.brightnessDistribution[binIndex]++;
            
            // Color histogram (sample every 10th pixel)
            if (x % 10 === 0 && y % 10 === 0) {
                features.colorHistogram.r[r]++;
                features.colorHistogram.g[g]++;
                features.colorHistogram.b[b]++;
            }
        }
    }
    
    // Average skin tone
    if (features.skinToneAverage.count > 0) {
        features.skinToneAverage.r /= features.skinToneAverage.count;
        features.skinToneAverage.g /= features.skinToneAverage.count;
        features.skinToneAverage.b /= features.skinToneAverage.count;
    }
    
    return features;
}

// Compare current face with captured face
function compareFaces(currentFeatures) {
    if (!capturedFaceData) return true; // No reference, assume same person
    
    const captured = capturedFaceData;
    const current = currentFeatures;
    
    // Compare skin tone (most reliable for person verification)
    const skinToneDiff = Math.sqrt(
        Math.pow(captured.skinToneAverage.r - current.skinToneAverage.r, 2) +
        Math.pow(captured.skinToneAverage.g - current.skinToneAverage.g, 2) +
        Math.pow(captured.skinToneAverage.b - current.skinToneAverage.b, 2)
    );
    
    // Compare brightness distribution
    let brightnessDiff = 0;
    for (let i = 0; i < 10; i++) {
        brightnessDiff += Math.abs(captured.brightnessDistribution[i] - current.brightnessDistribution[i]);
    }
    const totalPixels = canvas.width * canvas.height;
    brightnessDiff = brightnessDiff / totalPixels;
    
    // Compare color histograms
    let colorDiff = 0;
    for (let i = 0; i < 256; i += 16) { // Sample every 16th value
        colorDiff += Math.abs(captured.colorHistogram.r[i] - current.colorHistogram.r[i]);
        colorDiff += Math.abs(captured.colorHistogram.g[i] - current.colorHistogram.g[i]);
        colorDiff += Math.abs(captured.colorHistogram.b[i] - current.colorHistogram.b[i]);
    }
    
    // Thresholds for same person (adjusted for lighting variations)
    const isSamePerson = (
        skinToneDiff < 40 && // Allow some variation in skin tone due to lighting
        brightnessDiff < 0.15 && // Similar overall brightness
        colorDiff < 500 // Similar color distribution
    );
    
    return isSamePerson;
}

// Face detection using improved motion and presence detection
function startFaceDetection() {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    let previousImageData = null;
    
    // Add status indicator
    const statusDiv = document.createElement('div');
    statusDiv.id = 'faceStatus';
    statusDiv.style.position = 'fixed';
    statusDiv.style.top = '170px';
    statusDiv.style.right = '10px';
    statusDiv.style.background = '#10b981';
    statusDiv.style.color = 'white';
    statusDiv.style.padding = '8px 15px';
    statusDiv.style.borderRadius = '5px';
    statusDiv.style.fontSize = '14px';
    statusDiv.style.fontWeight = 'bold';
    statusDiv.style.zIndex = '1000';
    statusDiv.textContent = '✓ Face Detected';
    document.body.appendChild(statusDiv);
    
    // Check for face every 3 seconds
    faceDetectionInterval = setInterval(() => {
        if (!quizStarted || quizCompleted) return;
        
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        
        // Improved detection algorithm
        let pixelSum = 0;
        let nonBlackPixels = 0;
        let centerRegionActivity = 0;
        
        // Calculate center region (where face is likely to be)
        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;
        const centerRadius = Math.min(canvas.width, canvas.height) / 3;
        
        for (let y = 0; y < canvas.height; y++) {
            for (let x = 0; x < canvas.width; x++) {
                const i = (y * canvas.width + x) * 4;
                const r = imageData.data[i];
                const g = imageData.data[i + 1];
                const b = imageData.data[i + 2];
                
                const brightness = (r + g + b) / 3;
                pixelSum += brightness;
                
                // Count non-black pixels (indicating presence)
                if (brightness > 20) {
                    nonBlackPixels++;
                }
                
                // Check center region activity
                const distFromCenter = Math.sqrt(Math.pow(x - centerX, 2) + Math.pow(y - centerY, 2));
                if (distFromCenter < centerRadius && brightness > 30) {
                    centerRegionActivity++;
                }
            }
        }
        
        const totalPixels = canvas.width * canvas.height;
        const averageBrightness = pixelSum / totalPixels;
        const presenceRatio = nonBlackPixels / totalPixels;
        const centerActivity = centerRegionActivity / (Math.PI * centerRadius * centerRadius);
        
                // Enhanced face detection - detect skin tones and facial features
                let skinTonePixels = 0;
                let faceRegionComplexity = 0;
                
                // Detect skin tones (RGB ranges typical for human skin)
                for (let y = 0; y < canvas.height; y++) {
                    for (let x = 0; x < canvas.width; x++) {
                        const i = (y * canvas.width + x) * 4;
                        const r = imageData.data[i];
                        const g = imageData.data[i + 1];
                        const b = imageData.data[i + 2];
                        
                        // Check if pixel matches skin tone range - supports all skin tones including Indian/Asian/African
                        const isSkinTone = (
                            // Light to medium skin tones (including fair Indian skin)
                            (r > 95 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 15) ||
                            // Medium to brown skin tones (Indian, Asian, Hispanic)
                            (r > 80 && g > 35 && b > 15 && r > g && r > b && r - b > 15) ||
                            // Darker brown skin tones (Indian, Middle Eastern)
                            (r > 60 && g > 30 && b > 15 && r > g && r > b && r - b > 10) ||
                            // Dark skin tones (African, very dark Indian)
                            (r > 40 && g > 20 && b > 10 && r > g && r > b && r - b > 5) ||
                            // Very dark skin tones
                            (r > 25 && g > 15 && b > 8 && r >= g && r >= b)
                        );
                        
                        // Check center region for skin tones (where face should be)
                        const distFromCenter = Math.sqrt(Math.pow(x - centerX, 2) + Math.pow(y - centerY, 2));
                        if (distFromCenter < centerRadius && isSkinTone) {
                            skinTonePixels++;
                        }
                        
                        // Measure complexity in center region (faces have more detail than objects)
                        if (distFromCenter < centerRadius && y > 0 && x > 0) {
                            const prevPixel = (((y-1) * canvas.width + x) * 4);
                            const leftPixel = ((y * canvas.width + (x-1)) * 4);
                            const edgeStrength = Math.abs(r - imageData.data[prevPixel]) + 
                                               Math.abs(r - imageData.data[leftPixel]);
                            if (edgeStrength > 30) {
                                faceRegionComplexity++;
                            }
                        }
                    }
                }
                
                const skinToneRatio = skinTonePixels / (Math.PI * centerRadius * centerRadius);
                const complexityRatio = faceRegionComplexity / (Math.PI * centerRadius * centerRadius);
                
                // Check for motion first - more lenient
                let hasMotion = true;
                if (previousImageData) {
                    let diff = 0;
                    let significantChanges = 0;
                    for (let i = 0; i < imageData.data.length; i += 40) {
                        const pixelDiff = Math.abs(imageData.data[i] - previousImageData.data[i]);
                        diff += pixelDiff;
                        if (pixelDiff > 8) significantChanges++;
                    }
                    // More lenient motion requirement for all skin tones
                    hasMotion = (diff > 80 && significantChanges > 25) || skinToneRatio > 0.06 || complexityRatio > 0.04;
                }
                
                // Stricter detection - requires face to be clearly visible
                const isFaceDetected = (
                    averageBrightness > 25 && averageBrightness < 245 && // Wide lighting range
                    presenceRatio > 0.25 && // Must have content in frame
                    centerActivity > 0.3 && // Must have activity
                    skinToneRatio > 0.06 && // Must detect skin tone
                    hasMotion // Must have motion (prevents empty/static frames)
                );
                
                if (isFaceDetected) {
                    noFaceDetectedCount = 0;
                    
                    // Verify if it's the same person
                    const currentFeatures = extractFaceFeatures(imageData);
                    const isSamePerson = compareFaces(currentFeatures);
                    
                    if (isSamePerson) {
                        differentPersonCount = 0;
                        video.style.border = '3px solid #10b981';
                        statusDiv.style.background = '#10b981';
                        statusDiv.textContent = `✓ Identity Verified (Skin: ${(skinToneRatio*100).toFixed(1)}%)`;
                    } else {
                        differentPersonCount++;
                        video.style.border = '3px solid #ef4444';
                        statusDiv.style.background = '#ef4444';
                        
                        const secondsLeft = (MAX_DIFFERENT_PERSON_COUNT - differentPersonCount) * 3;
                        statusDiv.textContent = `⚠ DIFFERENT PERSON DETECTED! Closing in ${secondsLeft}s`;
                        
                        if (differentPersonCount >= MAX_DIFFERENT_PERSON_COUNT) {
                            statusDiv.textContent = '✗ TEST CLOSED - IDENTITY MISMATCH';
                            lockQuiz('Different person detected. The face does not match the initial capture. Test terminated.');
                            return;
                        }
                    }
                } else {
                    noFaceDetectedCount++;
                    video.style.border = '3px solid #f59e0b';
                    statusDiv.style.background = '#f59e0b';
                    
                    // Show clear warning - test will close quickly
                    const secondsLeft = (MAX_NO_FACE_COUNT - noFaceDetectedCount) * 3;
                    if (skinToneRatio < 0.06) {
                        statusDiv.textContent = `⚠ FACE NOT VISIBLE! Closing in ${secondsLeft}s`;
                    } else if (!hasMotion) {
                        statusDiv.textContent = `⚠ NO MOTION DETECTED! Closing in ${secondsLeft}s`;
                    } else if (centerActivity < 0.3) {
                        statusDiv.textContent = `⚠ FACE NOT IN FRAME! Closing in ${secondsLeft}s`;
                    } else {
                        statusDiv.textContent = `⚠ NO FACE! Closing in ${secondsLeft}s`;
                    }
                    
                    // Close test immediately when grace period ends
                    if (noFaceDetectedCount >= MAX_NO_FACE_COUNT) {
                        video.style.border = '3px solid #ef4444';
                        statusDiv.style.background = '#ef4444';
                        statusDiv.textContent = '✗ TEST CLOSED - FACE NOT VISIBLE';
                        lockQuiz('Your face was not visible in the camera. Test has been terminated.');
                    }
                }
        
        previousImageData = imageData;
    }, 3000);
}

const questions = [
    {
        question: "What is the shortcut key to copy selected text or files?",
        options: ["Ctrl + C", "Ctrl + V", "Ctrl + X", "Ctrl + Z"],
        correct: 0
    },
    {
        question: "Which shortcut key is used to paste copied content?",
        options: ["Ctrl + X", "Ctrl + C", "Ctrl + V", "Ctrl + P"],
        correct: 2
    },
    {
        question: "What does Ctrl + Z do?",
        options: ["Redo", "Save", "Undo", "Close"],
        correct: 2
    },
    {
        question: "Which shortcut opens the Task Manager?",
        options: ["Ctrl + Alt + Del", "Ctrl + Shift + Esc", "Alt + F4", "Win + X"],
        correct: 1
    },
    {
        question: "What is the shortcut to open File Explorer?",
        options: ["Win + D", "Win + E", "Win + R", "Win + L"],
        correct: 1
    },
    {
        question: "Which shortcut minimizes all windows and shows the desktop?",
        options: ["Win + M", "Win + D", "Alt + Tab", "Win + Home"],
        correct: 1
    },
    {
        question: "What does Alt + F4 do?",
        options: ["Minimize window", "Maximize window", "Close active window", "Switch windows"],
        correct: 2
    },
    {
        question: "Which shortcut is used to lock your computer?",
        options: ["Win + L", "Ctrl + L", "Alt + L", "Win + P"],
        correct: 0
    },
    {
        question: "What is the shortcut to take a screenshot of the entire screen?",
        options: ["Alt + Print Screen", "Print Screen", "Win + Shift + S", "Ctrl + Print Screen"],
        correct: 1
    },
    {
        question: "Which shortcut opens the Run dialog box?",
        options: ["Win + E", "Win + R", "Win + X", "Ctrl + R"],
        correct: 1
    },
    {
        question: "What does Ctrl + A do?",
        options: ["Select all", "Save all", "Close all", "Copy all"],
        correct: 0
    },
    {
        question: "Which shortcut is used to switch between open applications?",
        options: ["Ctrl + Tab", "Alt + Tab", "Win + Tab", "Shift + Tab"],
        correct: 1
    },
    {
        question: "What is the shortcut to open Settings in Windows?",
        options: ["Win + S", "Win + I", "Win + P", "Ctrl + I"],
        correct: 1
    },
    {
        question: "Which shortcut is used to cut selected text or files?",
        options: ["Ctrl + C", "Ctrl + V", "Ctrl + X", "Ctrl + D"],
        correct: 2
    },
    {
        question: "What does Ctrl + S do?",
        options: ["Search", "Select", "Save", "Screenshot"],
        correct: 2
    },
    {
        question: "Which shortcut opens the search function in Windows?",
        options: ["Win + F", "Win + S", "Ctrl + F", "Alt + S"],
        correct: 1
    },
    {
        question: "What is the shortcut to refresh the current page or window?",
        options: ["F4", "F5", "F6", "F7"],
        correct: 1
    },
    {
        question: "Which shortcut is used to rename a selected file or folder?",
        options: ["F1", "F2", "F3", "F4"],
        correct: 1
    },
    {
        question: "What does Ctrl + P do in most applications?",
        options: ["Paste", "Print", "Preview", "Properties"],
        correct: 1
    },
    {
        question: "Which shortcut opens a new window in File Explorer?",
        options: ["Ctrl + N", "Ctrl + W", "Alt + N", "Win + N"],
        correct: 0
    }
];

let currentQuestionIndex = 0;
let userAnswers = [];
let score = 0;

async function startQuiz() {
    // Verify email is stored
    userEmail = localStorage.getItem('userEmail') || userEmail;
    
    if (!userEmail) {
        alert('Please login first!');
        document.getElementById('startScreen').classList.remove('active');
        document.getElementById('loginScreen').classList.add('active');
        return;
    }
    
    // Initialize face detection before starting quiz
    await initializeFaceDetection();
    
    quizStarted = true;
    document.getElementById('startScreen').classList.remove('active');
    document.getElementById('quizScreen').classList.add('active');
    loadQuestion();
}

function loadQuestion() {
    const question = questions[currentQuestionIndex];
    const container = document.getElementById('questionContainer');
    
    container.innerHTML = `
        <div class="question-card">
            <div class="question-number">Question ${currentQuestionIndex + 1}</div>
            <div class="question-text">${question.question}</div>
            <div class="options">
                ${question.options.map((option, index) => `
                    <div class="option" onclick="selectOption(${index})" data-index="${index}">
                        ${option}
                    </div>
                `).join('')}
            </div>
        </div>
    `;

    document.getElementById('currentQuestion').textContent = currentQuestionIndex + 1;
    document.getElementById('totalQuestions').textContent = questions.length;
    
    const progress = ((currentQuestionIndex + 1) / questions.length) * 100;
    document.getElementById('progressFill').style.width = progress + '%';

    document.getElementById('nextBtn').disabled = true;
}

function selectOption(index) {
    // Remove previous selection
    document.querySelectorAll('.option').forEach(opt => {
        opt.classList.remove('selected');
    });

    // Add selection to clicked option
    const options = document.querySelectorAll('.option');
    options[index].classList.add('selected');

    // Store user answer
    userAnswers[currentQuestionIndex] = index;

    // Enable next button
    document.getElementById('nextBtn').disabled = false;
}

function nextQuestion() {
    currentQuestionIndex++;

    if (currentQuestionIndex < questions.length) {
        loadQuestion();
    } else {
        showResults();
    }
}

function showResults() {
    quizCompleted = true; // Mark quiz as completed
    
    // Stop face detection
    if (faceDetectionInterval) {
        clearInterval(faceDetectionInterval);
    }
    
    // Stop camera and remove elements
    if (video && video.srcObject) {
        video.srcObject.getTracks().forEach(track => track.stop());
        video.style.display = 'none';
    }
    
    // Remove status indicator
    const statusDiv = document.getElementById('faceStatus');
    if (statusDiv) {
        statusDiv.remove();
    }
    
    // Calculate score
    score = 0;
    questions.forEach((question, index) => {
        if (userAnswers[index] === question.correct) {
            score++;
        }
    });

    // Hide quiz screen, show results
    document.getElementById('quizScreen').classList.remove('active');
    document.getElementById('resultsScreen').classList.add('active');

    // Display score
    document.getElementById('scoreDisplay').textContent = `${score}/${questions.length}`;

    // Performance message
    const percentage = (score / questions.length) * 100;
    let performanceText = '';
    if (percentage === 100) {
        performanceText = '🏆 Perfect Score! You are a Windows Shortcut Master!';
    } else if (percentage >= 80) {
        performanceText = '🌟 Excellent! Great knowledge of Windows shortcuts!';
    } else if (percentage >= 60) {
        performanceText = '👍 Good job! Keep practicing to improve!';
    } else if (percentage >= 40) {
        performanceText = '📚 Fair! Study more shortcuts to get better!';
    } else {
        performanceText = '💪 Keep learning! Practice makes perfect!';
    }
    document.getElementById('performanceText').textContent = performanceText;

    // Show answer review
    const reviewContainer = document.getElementById('answerReview');
    let reviewHTML = '<h3>Answer Review:</h3>';
    
    questions.forEach((question, index) => {
        const userAnswer = userAnswers[index];
        const isCorrect = userAnswer === question.correct;
        
        reviewHTML += `
            <div class="review-item">
                <div class="review-question">Q${index + 1}: ${question.question}</div>
                <div class="review-answer ${isCorrect ? 'correct' : 'incorrect'}">
                    Your answer: ${question.options[userAnswer]} ${isCorrect ? '✓' : '✗'}
                </div>
                ${!isCorrect ? `<div class="review-answer correct">Correct answer: ${question.options[question.correct]} ✓</div>` : ''}
            </div>
        `;
    });

    reviewContainer.innerHTML = reviewHTML;
}

function restartQuiz() {
    // Lock the quiz after first completion
    localStorage.setItem('quizLocked', 'true');
    localStorage.setItem('lockTime', new Date().toISOString());
    localStorage.setItem('quizScore', score);
    localStorage.setItem('quizTotal', questions.length);
    
    alert('Quiz completed! This quiz is now locked and cannot be retaken.');
    
    document.body.innerHTML = `
        <div style="display: flex; justify-content: center; align-items: center; height: 100vh; background: linear-gradient(135deg, #1a0033 0%, #000000 100%); color: white; font-family: Arial, sans-serif; text-align: center; padding: 20px;">
            <div>
                <h1 style="font-size: 3em; margin-bottom: 20px;">✅ Quiz Completed</h1>
                <p style="font-size: 1.2em; margin-bottom: 10px;">Email: ${userEmail}</p>
                <p style="font-size: 1.5em; margin-bottom: 20px;">Your score: ${score}/${questions.length}</p>
                <p style="font-size: 1.2em;">The quiz is now locked and cannot be retaken.</p>
                <p style="font-size: 0.9em; margin-top: 30px; opacity: 0.8;">Completed at: ${new Date().toLocaleString()}</p>
            </div>
        </div>
    `;
}
