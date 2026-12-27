import { MyComposition } from './Composition'
import { Composition } from 'remotion'
import { Sarvam } from './Sarvam'
import { Walkthrough } from './Walkthrough'
import { CloserLook } from './CloserLook'
import { Listening } from './Listening'
import { Connector } from './Connector'
import { StudioDemo } from './StudioDemo'
import { GoldenAngle } from './GoldenAngle'

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <MyComposition />
      <Composition
        id="GoldenAngle"
        component={GoldenAngle}
        width={1920}
        height={1080}
        fps={30}
        durationInFrames={660}
      />
      <Composition
        id="SarvamStudio"
        component={StudioDemo}
        width={1920}
        height={1080}
        fps={60}
        durationInFrames={1800}
      />
      <Composition
        id="SarvamConnector"
        component={Connector}
        width={1920}
        height={1080}
        fps={60}
        durationInFrames={900}
      />
      <Composition
        id="CloserLook"
        component={CloserLook}
        width={1920}
        height={1080}
        fps={60}
        durationInFrames={7200}
      />
      <Composition
        id="ReadAloud"
        component={Listening}
        width={1920}
        height={1080}
        fps={60}
        durationInFrames={900}
      />
      <Composition
        id="Leafset60"
        component={Walkthrough}
        width={1920}
        height={1080}
        fps={60}
        durationInFrames={3600}
      />
      <Composition
        id="Sarvam15"
        component={Sarvam}
        width={1920}
        height={1080}
        fps={60}
        durationInFrames={900}
      />
    </>
  )
}
