document.addEventListener('DOMContentLoaded', () => {

    const videoElement = document.getElementById('webcam');
    const canvasElement = document.getElementById('drawingCanvas');
    const canvasCtx = canvasElement.getContext('2d');
    const handCursor = document.getElementById('hand-cursor');
    const loader = document.getElementById('loader');
    
    // NUOVO: Riferimenti al canvas per la guida visiva
    const guideCanvas = document.getElementById('guideCanvas');
    const guideCtx = guideCanvas.getContext('2d');

    // Variabili di stato
    let isDrawing = false;
    let lastX, lastY;
    let isHandPresent = false;
    let isPinching = false;
    
    // Configurazione Disegno
    let brushColor = '#000000'; // Colore iniziale nero, per il foglio bianco
    let brushSize = 10;
    let canvasBackgroundColor = '#ffffff'; // NUOVO: Sfondo di default

    const colors = [
        '#ffffff', '#c0c0c0', '#808080', '#000000',
        '#ff0000', '#ff8000', '#ffff00', '#80ff00',
        '#00ff00', '#00ff80', '#00ffff', '#0080ff',
        '#0000ff', '#8000ff', '#ff00ff', '#ff0080'
    ];

    // Funzione per pulire e ridisegnare lo sfondo
    function clearCanvas() {
        canvasCtx.fillStyle = canvasBackgroundColor;
        canvasCtx.fillRect(0, 0, canvasElement.width, canvasElement.height);
    }

    function setupCanvas() {
        const parent = canvasElement.parentElement;
        canvasElement.width = parent.clientWidth;
        canvasElement.height = parent.clientHeight;

        // NUOVO: Adatta anche le dimensioni del canvas guida
        guideCanvas.width = videoElement.videoWidth;
        guideCanvas.height = videoElement.videoHeight;
        
        canvasCtx.lineJoin = 'round';
        canvasCtx.lineCap = 'round';
        clearCanvas(); // Imposta lo sfondo iniziale
    }

    function setupPalette() {
        const paletteContainer = document.getElementById('colorPalette');
        colors.forEach(color => {
            const swatch = document.createElement('div');
            swatch.classList.add('color-swatch');
            swatch.style.backgroundColor = color;
            swatch.dataset.color = color;
            if (color === brushColor) {
                swatch.classList.add('active');
            }
            swatch.addEventListener('click', () => {
                brushColor = color;
                document.querySelector('.color-swatch.active').classList.remove('active');
                swatch.classList.add('active');
            });
            paletteContainer.appendChild(swatch);
        });
    }
    
    function setupControls() {
        const brushSizeSlider = document.getElementById('brushSize');
        brushSizeSlider.addEventListener('input', (e) => {
            brushSize = e.target.value;
        });

        const clearButton = document.getElementById('clearButton');
        clearButton.addEventListener('click', clearCanvas);

        // NUOVO: Logica per i pulsanti dello sfondo
        const bgWhiteButton = document.getElementById('bgWhiteButton');
        const bgBlackButton = document.getElementById('bgBlackButton');

        bgWhiteButton.addEventListener('click', () => {
            canvasBackgroundColor = '#ffffff';
            clearCanvas();
            bgWhiteButton.classList.add('active');
            bgBlackButton.classList.remove('active');
        });

        bgBlackButton.addEventListener('click', () => {
            canvasBackgroundColor = '#000000';
            clearCanvas();
            bgBlackButton.classList.add('active');
            bgWhiteButton.classList.remove('active');
        });

        // NUOVO: Logica per la documentazione collassabile
        const headers = document.querySelectorAll('.collapsible-header');
        headers.forEach(header => {
            header.addEventListener('click', () => {
                header.classList.toggle('active');
                const content = header.nextElementSibling;
                if (content.style.maxHeight) {
                    content.style.maxHeight = null;
                } else {
                    content.style.maxHeight = content.scrollHeight + "px";
                }
            });
        });
    }

    function drawLine(x1, y1, x2, y2) {
        canvasCtx.beginPath();
        canvasCtx.strokeStyle = brushColor;
        canvasCtx.lineWidth = brushSize;
        canvasCtx.moveTo(x1, y1);
        canvasCtx.lineTo(x2, y2);
        canvasCtx.stroke();
    }
    
    function updateCursor(x, y) {
        handCursor.style.left = `${x}px`;
        handCursor.style.top = `${y}px`;
        handCursor.style.display = 'block';
    }

    // Funzione principale di MediaPipe
    function onResults(results) {
        // NUOVO: Disegna la camera e i landmark sulla finestra guida
        guideCtx.save();
        guideCtx.clearRect(0, 0, guideCanvas.width, guideCanvas.height);
        guideCtx.drawImage(results.image, 0, 0, guideCanvas.width, guideCanvas.height);

        isHandPresent = results.multiHandLandmarks && results.multiHandLandmarks.length > 0;

        if (isHandPresent) {
            for (const landmarks of results.multiHandLandmarks) {
                drawConnectors(guideCtx, landmarks, HAND_CONNECTIONS, {color: '#00FF00', lineWidth: 5});
                drawLandmarks(guideCtx, landmarks, {color: '#FF0000', lineWidth: 2});
            }
        }
        guideCtx.restore();

        // ---- Logica di disegno (invariata) ----

        if (!isHandPresent) {
            handCursor.style.display = 'none';
            isDrawing = false;
            return;
        }

        const landmarks = results.multiHandLandmarks[0];
        const indexTip = landmarks[8];
        const thumbTip = landmarks[4];
        
        const canvasX = canvasElement.width * (1 - indexTip.x);
        const canvasY = canvasElement.height * indexTip.y;
        
        updateCursor(canvasX, canvasY);

        const distance = Math.hypot(indexTip.x - thumbTip.x, indexTip.y - thumbTip.y);
        const pinchThreshold = 0.06;
        
        isPinching = distance < pinchThreshold;
        handCursor.classList.toggle('pinching', isPinching);

        if (isPinching) {
            const elementUnderCursor = document.elementFromPoint(canvasX, canvasY);
            if (elementUnderCursor) {
                 if (elementUnderCursor.classList.contains('color-swatch')) {
                    elementUnderCursor.click();
                 } else if (elementUnderCursor.id === 'clearButton' || elementUnderCursor.classList.contains('bg-button')) {
                    elementUnderCursor.click();
                 }
            }

            if (!isDrawing) {
                isDrawing = true;
                [lastX, lastY] = [canvasX, canvasY];
            }
            drawLine(lastX, lastY, canvasX, canvasY);
            [lastX, lastY] = [canvasX, canvasY];
        } else {
            isDrawing = false;
        }
    }

    // Inizializzazione di MediaPipe Hands
    const hands = new Hands({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
    });
    hands.setOptions({
        maxNumHands: 1, modelComplexity: 1, minDetectionConfidence: 0.6, minTrackingConfidence: 0.6
    });
    hands.onResults(onResults);

    // Inizializzazione della Camera
    const camera = new Camera(videoElement, {
        onFrame: async () => {
            if (videoElement.videoWidth) {
                // Assicurati che il canvas guida sia dimensionato correttamente una volta che il video parte
                if (guideCanvas.width !== videoElement.videoWidth) {
                    guideCanvas.width = videoElement.videoWidth;
                    guideCanvas.height = videoElement.videoHeight;
                }
                await hands.send({ image: videoElement });
            }
        },
        width: 1280, height: 720
    });

    async function start() {
        setupCanvas();
        setupPalette();
        setupControls();
        await camera.start();
        loader.style.display = 'none';
    }
    
    start();
    window.addEventListener('resize', setupCanvas);
});