import { useId } from 'react'
import page from './running-page.svg'
import './brand.css'

// The outlines preserve the serif lettering at every scale. The paths inside
// them follow a broad nib and only control the order in which ink appears.
type Letter = {
  outline: string
  strokes: [path: string, width: number, duration: number, delay: number][]
}
const e: Letter = {
  outline:
    'M902 451C905 487 944 500 970 477C975 474 980 479 977 485C951 541 862 525 864 455C865 418 891 392 923 392C952 391 977 412 977 443Q977 448 972 448H905Q902 448 902 451ZM905 435H936Q942 435 940 425C938 400 906 396 902 431Q901 435 905 435Z',
  strokes: [
    ['M913 442H959Q959 411 929 402C908 397 884 417 884 454C884 510 949 526 975 479', 50, 305, 0],
  ],
}
const letters: [letter: Letter, x: number, start: number][] = [
  [
    {
      outline:
        'M721 350H803C809 350 810 360 803 362C787 365 784 371 784 393V468Q784 496 790 497Q825 507 846 460C849 454 858 456 858 462V511Q858 517 852 517H722C716 517 715 507 722 505Q739 502 739 483V392Q739 366 721 362C715 361 715 350 721 350Z',
      strokes: [
        ['M717 355H807', 29, 83, 0],
        ['M762 355V510', 58, 172, 45],
        ['M716 513H812Q848 508 853 456', 43, 150, 169],
      ],
    },
    0,
    100,
  ],
  [e, 0, 332],
  [
    {
      outline:
        'M1049 435C1050 415 1046 405 1032 405C1025 405 1021 413 1021 422C1020 446 985 445 986 422C987 404 1011 390 1041 391C1071 392 1088 405 1088 431V484Q1088 500 1099 492C1105 488 1107 496 1103 501C1089 523 1065 525 1052 503C1025 531 979 519 982 486C985 453 1030 448 1045 441Q1049 439 1049 435ZM1049 456Q1049 452 1045 454C1031 460 1021 465 1020 478C1020 495 1039 499 1049 488Z',
      strokes: [
        ['M1003 427C1003 388 1068 393 1068 427V485Q1069 518 1104 495', 47, 239, 0],
        ['M1056 443C1018 458 999 464 1001 484C1002 509 1035 515 1054 494', 44, 147, 110],
      ],
    },
    0,
    550,
  ],
  [
    {
      outline:
        'M1105 395H1116Q1120 395 1120 391C1120 353 1146 333 1174 333C1201 333 1215 350 1211 366C1207 382 1184 384 1178 363C1173 345 1160 352 1160 368V391Q1160 394 1164 394H1186Q1191 394 1191 399V407Q1191 411 1186 411H1165Q1161 411 1161 415L1162 482Q1162 502 1178 505C1184 507 1184 517 1177 517H1108C1101 517 1101 507 1108 505Q1121 503 1121 483V415Q1121 411 1117 411H1105Q1100 411 1100 406V400Q1100 395 1105 395Z',
      strokes: [
        ['M1196 361C1192 330 1140 338 1140 384V510', 51, 217, 0],
        ['M1100 402H1192', 24, 94, 101],
        ['M1104 511H1180', 29, 77, 175],
      ],
    },
    0,
    734,
  ],
  [
    {
      outline:
        'M1287 401V427C1287 433 1279 435 1275 428C1254 386 1218 406 1236 425C1249 436 1292 442 1292 478C1292 512 1257 522 1228 519L1200 514Q1195 514 1195 508V477C1195 470 1204 469 1207 475C1222 520 1268 512 1253 486C1246 470 1197 468 1197 431C1197 401 1223 386 1259 392L1282 395Q1287 395 1287 401Z',
      strokes: [
        [
          'M1283 430Q1274 399 1243 399C1205 399 1208 441 1243 453C1286 467 1285 510 1240 512Q1206 512 1199 473',
          49,
          251,
          0,
        ],
      ],
    },
    0,
    920,
  ],
  [e, 433, 1110],
  [
    {
      outline:
        'M1414 395Q1427 393 1430 387L1462 362C1467 359 1471 361 1471 366V390Q1471 394 1475 394H1499Q1504 394 1504 399V407Q1504 412 1499 412H1474Q1470 412 1470 416V468Q1470 501 1499 485C1506 481 1509 488 1505 495C1490 528 1428 530 1428 485V416Q1428 412 1424 412H1414Q1409 412 1409 407V402Q1409 396 1414 395Z',
      strokes: [
        ['M1465 358Q1448 378 1449 416V478Q1451 520 1506 487', 54, 225, 0],
        ['M1407 402H1505', 27, 93, 114],
      ],
    },
    0,
    1335,
  ],
]

export function RunningPage() {
  return <img src={page} className="runningPage" alt="" />
}

export function Brand({ write = false }: { write?: boolean }) {
  const id = useId()
  return (
    <span className={write ? 'leafset writing' : 'leafset'} role="img" aria-label="Leafset">
      <RunningPage />
      <svg
        viewBox="713 329 798 196"
        aria-hidden="true"
        className="lettering"
        fill="currentColor"
        fillRule="evenodd"
      >
        {letters.map(([letter, x, start], i) => {
          const key = id + '-ink-' + i
          return (
            <g key={key} transform={'translate(' + x + ' 0)'}>
              {write && (
                <mask id={key} maskUnits="userSpaceOnUse" x="700" y="310" width="840" height="240">
                  {letter.strokes.map(([path, width, duration, delay], j) => (
                    <path
                      key={j}
                      className="pen"
                      d={path}
                      strokeWidth={width}
                      stroke="white"
                      fill="none"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      pathLength={1}
                      style={{
                        animationDelay: start + delay + 'ms',
                        animationDuration: duration + 'ms',
                      }}
                    />
                  ))}
                </mask>
              )}
              <path d={letter.outline} mask={write ? 'url(#' + key + ')' : undefined} />
            </g>
          )
        })}
      </svg>
    </span>
  )
}
