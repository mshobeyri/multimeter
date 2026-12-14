import PageHero from '../components/PageHero'
import TutorialPlaylistShowcase from '../components/TutorialPlaylistShowcase'
import Seo from '../components/Seo'
import { playlists } from 'virtual:youtube-playlist'

const tutorialPlaylist = playlists.find(
  (playlist) => playlist.id === 'PL_GvdPBZ-KR4nlMq1dE8BryC75z8jzTfL',
)

export default function Tutorials() {
  if (!tutorialPlaylist) {
    return null
  }

  return (
    <div className="bg-surface pb-24">
      <Seo
        title="Tutorials — Multimeter"
        description="Multimeter tutorials for YAML .mmt files, API tests, MCP, and CI with testlight."
        path="/tutorials"
      />
      <PageHero
        eyebrow="Learn"
        title="Tutorials"
        lead="YAML .mmt files, API tests, MCP, and CI with testlight — short lessons in order."
      />
      <section className="taste-section border-t border-border !pt-10 !pb-0">
        <div className="taste-wrap max-w-7xl">
          <TutorialPlaylistShowcase
            playlist={tutorialPlaylist}
            reverseVideos={true}
            useRawTitles={true}
            showPrefixBadge={false}
          />
        </div>
      </section>
    </div>
  )
}
