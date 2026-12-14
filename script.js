
/* =========================
   움직임 설정
========================= */

const influenceRadius = 3;
const friction = .978;
const impulse = .09;

// 자동 복귀 설정
const returnDelay = 3000;     // 복귀 대기 시간 3초
const returnDuration = 3500;  // 복귀 시간 3.5초

// 개별 모빌의 복귀 시간 편차
const returnDelayVariation = 2500;
const returnDurationVariation = 2000;

// 좌우 흔들림 설정
const swayAmount = 30;        // 최대 흔들림 폭(px)
const swaySpeed = .003;      // 흔들림 속도
const swaySmooth = .06;      // 흔들림 부드러움
const swayFriction = .992;   // 흔들림 감쇠


/* =========================
   이미지 설정
========================= */

const frontImages = {}, backImages = {};

for (let i = 1; i <= 63; i++) {
    const num = String(i).padStart(2, '0');

    frontImages[i] = `images/back-${num}.png`;
    backImages[i] = `images/front-${num}.png`;
}


/* =========================
   기본 설정
========================= */

const stage = document.querySelector('#stage');
const grid = document.querySelector('#mobile');
const tiles = [], threads = [];

let paused = false;
let transition = false;
let back = false;
let lx = null, ly = null;
let clock = 0;


/* =========================
   SVG 실 생성
========================= */

const svgNS = 'http://www.w3.org/2000/svg';
const threadSvg = document.createElementNS(svgNS, 'svg');

threadSvg.style.cssText = `
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    overflow: hidden;
`;

document.querySelector('#threads').append(threadSvg);

for (let i = 0; i < 7; i++) {
    const line = document.createElementNS(svgNS, 'path');

    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', 'rgba(255,255,255,.32)');
    line.setAttribute('stroke-width', '1');

    threadSvg.append(line);
    threads.push(line);
}


/* =========================
   모빌 생성
========================= */

for (let i = 0; i < 63; i++) {
    const h = document.createElement('div');
    h.className = 'holder';

    const t = document.createElement('div');
    t.className = 'tile';

    const shines = [];

    for (const [name, images] of [
        ['front', frontImages],
        ['back', backImages]
    ]) {
        const f = document.createElement('div');
        f.className = 'face ' + name;

        if (images[i + 1]) {
            f.style.backgroundImage = `url("${images[i + 1]}")`;
        }

        const s = document.createElement('div');
        s.className = 'shine';

        f.append(s);
        shines.push(s);
        t.append(f);
    }

    for (const name of ['left', 'right', 'top', 'bottom']) {
        const f = document.createElement('div');
        f.className = 'edge ' + name;
        t.append(f);
    }

    h.append(t);
    grid.append(h);

    tiles.push({
        h, t, shines,

        // 회전
        a: 0,
        x: 0,
        v: 0,

        // 좌우 흔들림
        sway: 0,
        swayPower: 0,

        // 상태
        active: false,
        returning: false,
        lastTouch: 0,
        returnDelayOffset: Math.random() * returnDelayVariation,
returnDurationOffset: (Math.random() - .5) * returnDurationVariation,

        // 기본 회전 속도
        b: (i % 2 ? 1 : -1) * (.12 + i % 5 * .06)
    });
}


/* =========================
   크기 및 위치 계산
========================= */

let gloss = .2;
let stageRect;

function resize() {
    stageRect = stage.getBoundingClientRect();

    const stageStyle = getComputedStyle(stage);
    const gridStyle = getComputedStyle(grid);

    gloss = parseFloat(
        stageStyle.getPropertyValue('--gloss')
    ) || 0;

    const gap = parseFloat(gridStyle.columnGap) || 0;

    tiles.forEach(o => {
        const b = o.h.getBoundingClientRect();

        o.h.style.setProperty('--half', b.width / 2 + 'px');

        o.cx = b.left + b.width / 2 - o.sway;
        o.cy = b.top + b.height / 2;
        o.size = b.width;

        o.r = (b.width + gap) * influenceRadius;
    });

    threadSvg.setAttribute(
        'viewBox',
        `0 0 ${stageRect.width} ${stageRect.height}`
    );

    const threadColor =
        stageStyle.getPropertyValue('--thread-color').trim()
        || 'rgba(255,255,255,.32)';

    const threadWidth =
        parseFloat(stageStyle.getPropertyValue('--thread-width'))
        || 1;

    threads.forEach(line => {
        line.setAttribute('stroke', threadColor);
        line.setAttribute('stroke-width', threadWidth);
    });

    updateThreads();
}


/* =========================
   실 움직임 업데이트
========================= */

function updateThreads() {
    if (!stageRect) return;

    threads.forEach((line, col) => {
        const first = tiles[col];

        // 천장 연결점은 항상 고정
        let d = `M ${first.cx - stageRect.left} 0`;

        // 각 정사각형의 중심을 연결
        for (let row = 0; row < 9; row++) {
            const o = tiles[row * 7 + col];

            const x = o.cx - stageRect.left + o.sway;
            const y = o.cy - stageRect.top;

            d += ` L ${x} ${y}`;
        }

        // 마지막 정사각형 안쪽에서 실 종료
        const last = tiles[56 + col];

        d += ` L ${last.cx - stageRect.left + last.sway}
                  ${last.cy - stageRect.top}`;

        line.setAttribute('d', d);
    });
}

new ResizeObserver(resize).observe(stage);
window.addEventListener('scroll', resize, { passive: true });

resize();


/* =========================
   마우스 인터랙션
========================= */

stage.addEventListener('pointermove', e => {
    if (paused || transition || e.target.closest('button')) {
        lx = ly = null;
        return;
    }

    const speed = lx === null
        ? 10
        : Math.min(
            40,
            Math.hypot(e.clientX - lx, e.clientY - ly)
        );

    if (speed > 0) {
        tiles.forEach((o, i) => {
            const d = Math.hypot(
                e.clientX - (o.cx + o.sway),
                e.clientY - o.cy
            );

            if (d < o.r) {
                const strength = 1 - d / o.r;

                o.active = true;
                o.returning = false;
                o.lastTouch = clock;

                // 회전 가속
                o.v = Math.max(-18, Math.min(18,
                    o.v + (i % 2 ? 1 : -1)
                    * speed * impulse * strength ** 2
                ));

                // 좌우 흔들림 가속
                o.swayPower = Math.min(
                    1,
                    o.swayPower + speed * .015 * strength
                );
            }
        });
    }

    lx = e.clientX;
    ly = e.clientY;
});

stage.addEventListener('pointerleave', () => {
    lx = ly = null;
});


/* =========================
   버튼 기능
========================= */

const p = document.querySelector('#pause');
const full = document.querySelector('#full');

function updatePause() {
    p.querySelector('img').src =
        paused ? 'icons/play.svg' : 'icons/pause.svg';

    p.setAttribute(
        'aria-label',
        paused ? 'Play' : 'Pause'
    );
}

function align(to) {
    transition = true;
    paused = false;

    updatePause();
    lx = ly = null;

    tiles.forEach((o, i) => {
        o.start = o.a;
        o.startX = o.x;
        o.startSway = o.sway;

        o.target = to +
            360 * Math.round((o.a - to) / 360);

        o.v = 0;
        o.active = false;
        o.returning = false;
        o.swayPower = 0;

        o.time = clock + (i % 7) * 22;
        o.duration = 850 + (i % 5) * 80;
    });
}

// ASIDES 초기화
document.querySelector('#reset').onclick = () => {
    back = false;
    align(0);
};

// 앞뒷면 전환
document.querySelector('#flip').onclick = () => {
    back = !back;
    align(back ? 180 : 0);
};

// 일시정지 및 재생
p.onclick = () => {
    if (!transition) {
        paused = !paused;
        updatePause();
        lx = ly = null;
    }
};

// 전체 화면
full.onclick = async () => {
    try {
        if (document.fullscreenElement) {
            await document.exitFullscreen();
        } else {
            await stage.requestFullscreen();
        }
    } catch (e) {
        alert('이 브라우저에서는 전체 화면을 사용할 수 없습니다.');
    }
};

document.addEventListener('fullscreenchange', () => {
    full.querySelector('img').src = document.fullscreenElement
        ? 'icons/exit-fullscreen.svg'
        : 'icons/fullscreen.svg';

    resize();
});


/* =========================
   애니메이션
========================= */

let prev = performance.now();

function animate(ms) {
    const elapsed = Math.min(
        41.667,
        Math.max(0, ms - prev)
    );

    const dt = elapsed / 16.667;

    prev = ms;

    if (paused) {
        requestAnimationFrame(animate);
        return;
    }

    clock += elapsed;

    let done = true;
    let threadsChanged = false;

    tiles.forEach((o, i) => {

        const row = Math.floor(i / 7);
        const col = i % 7;
        const previousSway = o.sway;


        /* -------------------------
           버튼을 통한 전체 정렬
        ------------------------- */

        if (transition) {
            const q = Math.max(0, Math.min(1,
                (clock - o.time) / o.duration
            ));

            const ease = q * q * (3 - 2 * q);

            o.a = o.start +
                (o.target - o.start) * ease;

            o.x = o.startX * (1 - ease);

            o.sway = o.startSway * (1 - ease);

            if (q < 1) {
                done = false;
            } else {
                o.sway = 0;
                o.x = 0;
                o.a = back ? 180 : 0;
            }
        }


        /* -------------------------
           개별 모빌 움직임
        ------------------------- */

        else if (o.active) {

            // 자동 복귀 시작
            if (!o.returning &&
                clock - o.lastTouch >= returnDelay + o.returnDelayOffset) {

                o.returning = true;

                o.returnStart = clock;
                o.returnAngle = o.a;
                o.returnX = o.x;
                o.returnSway = o.sway;

                const target = back ? 180 : 0;

// 현재 회전 방향 확인
const direction = Math.sign(o.b + o.v);

// 기존 회전 방향을 유지하면서 복귀
if (direction >= 0) {
    o.returnTarget = target +
        360 * Math.ceil((o.a - target) / 360);
} else {
    o.returnTarget = target +
        360 * Math.floor((o.a - target) / 360);
}

o.v = 0;
                o.swayPower = 0;
            }


            /* -------------------------
               자동 복귀 애니메이션
            ------------------------- */

            if (o.returning) {
                const q = Math.min(
                    1,
                    (clock - o.returnStart) /
(returnDuration + o.returnDurationOffset)
                );

                const ease = q * q * (3 - 2 * q);

                o.a = o.returnAngle +
                    (o.returnTarget - o.returnAngle) * ease;

                o.x = o.returnX * (1 - ease);

                // 좌우 위치도 함께 복귀
                o.sway = o.returnSway * (1 - ease);

                if (q >= 1) {
                    o.a = back ? 180 : 0;
                    o.x = 0;
                    o.v = 0;

                    o.sway = 0;
                    o.swayPower = 0;

                    o.active = false;
                    o.returning = false;
                }
            }


            /* -------------------------
               관성 회전 및 좌우 흔들림
            ------------------------- */

            else {
                // 기존 회전 움직임
                o.v *= Math.pow(friction, dt);

                o.a += (o.b + o.v) * dt;

                o.x += (
                    Math.sin(clock * .0007 + i) * 9 - o.x
                ) * .045 * dt;


                // 좌우 흔들림 감쇠
                o.swayPower *= Math.pow(swayFriction, dt);

                // 아래쪽일수록 크게 흔들림
                const rowFactor = (row + 1) / 9;

                // 실마다 조금씩 다른 움직임
                const swayTarget =
                    Math.sin(
                        clock * swaySpeed
                        + col * .8
                        - row * .25
                    )
                    * swayAmount
                    * rowFactor
                    * o.swayPower;

                // 부드러운 좌우 이동
                o.sway += (swayTarget - o.sway)
                    * (1 - Math.pow(1 - swaySmooth, dt));
            }

        } else {
            return;
        }


        /* -------------------------
           움직임 적용
        ------------------------- */

        // 정사각형 회전
        o.t.style.transform =
            `rotateY(${o.a}deg) rotateX(${o.x}deg)`;

        // 정사각형 좌우 이동
        o.h.style.transform =
            `translateX(${o.sway}px)`;

        if (previousSway !== o.sway) {
            threadsChanged = true;
        }


        /* -------------------------
           광택 효과
        ------------------------- */

        for (let j = 0; j < 2; j++) {
            const light = Math.pow(Math.max(0,
                Math.cos(
                    o.a * Math.PI / 180
                    + j * Math.PI - .9
                )
            ), 16);

            o.shines[j].style.opacity =
                (light * gloss).toFixed(3);
        }
    });


    /* -------------------------
       실 위치 업데이트
    ------------------------- */

    if (threadsChanged) {
        updateThreads();
    }

    if (transition && done) {
        transition = false;
    }

    requestAnimationFrame(animate);
}

requestAnimationFrame(animate);
