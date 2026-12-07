import { Page } from "@/components/ui/Page";
import { LoadingBlock, LoadingFrame } from "@/components/ui/LoadingScreen";

/**
 * Reach, waiting.
 *
 * Drawn at the real shape of the screen: the range pills, three figures
 * across, the chart, then the two tables. The cards are the part worth
 * getting right — three blocks in a row is what says "figures are coming"
 * rather than "a list is coming".
 */
export default function Loading() {
  return (
    <LoadingFrame label="Loading the reach figures">
      <Page width={880} top={56} gap={26}>
        <div className="flex flex-col gap-[10px]" aria-hidden="true">
          <LoadingBlock index={0} height={42} className="w-[26%]" />
          <LoadingBlock index={1} height={16} className="w-[64%]" />
        </div>

        <div className="flex flex-wrap gap-[10px]" aria-hidden="true">
          {["w-[96px]", "w-[104px]", "w-[104px]", "w-[108px]"].map(
            (width, index) => (
              <LoadingBlock
                key={width}
                index={index}
                height={44}
                radius="rounded-full"
                className={width}
              />
            ),
          )}
        </div>

        <div className="grid gap-[14px] sm:grid-cols-3" aria-hidden="true">
          {[0, 1, 2].map((index) => (
            <LoadingBlock key={index} index={index} height={150} />
          ))}
        </div>

        <LoadingBlock index={1} height={240} />

        <div className="flex flex-col gap-[14px]" aria-hidden="true">
          <LoadingBlock index={0} height={26} className="w-[34%]" />
          <LoadingBlock index={1} height={180} />
        </div>
      </Page>
    </LoadingFrame>
  );
}
