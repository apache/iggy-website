# Tiered storage and geo peers

> Configure object storage for sealed segments, shadow streams and consumer positions across datacenters.

Rendered page: https://iggy.apache.org/docs/server/tiered-storage/

Source: https://github.com/apache/iggy/blob/master/core/server/README.md#tiered-storage

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

## Tiered storage

The `[tiered_storage]` section of [config.toml](https://iggy.apache.org/docs/server/configuration/#tiered_storage) names an object
store for the sealed segments of tiered topics. A topic with `tiered_storage`
on uploads each sealed segment there, removes the local copy once local
retention allows it, and reads the segment back from the store when a poll
asks for it. Geo topics keep their messages in the same store: see
[geo topics](https://iggy.apache.org/docs/clustering/geo-topics.md).

The cluster accepts `tiered_storage` on a topic only while every node has a
backend and passes the store identity check described below. Until then the
request fails with `FeatureUnavailable`.

A poll reads an object in the store in blocks of `read_cache_block_size`,
256 KiB by default, and each shard keeps up to `read_cache_size` of them in
memory: tiered and long-term segments, the indexes of long-term segments, fresh
objects, and the segments of geo peers. The index of a tiered segment is not
kept there: a poll fetches it once into a local index file on disk. A smaller
block wastes less on small or random reads, and a larger one suits consumers
that read forward. A poll of bytes that
another poll read a moment ago takes them from there, and polls that miss the
same block at once share one read. When polls read a segment in order, the
shard also fetches up to `read_ahead` bytes past the last poll before any poll
asks for them, on into the next segment. These fetches take the speculative
fetch caps of `[tiered_storage.jobs]`. One starts only while no fetch that a
poll waits for is queued, and it can run beside the ones that already run. The
same budget holds the fresh objects a shard uploads for geo topics, in up to
seven eighths of it, until the long-term rewrite takes their messages, so a
consumer at the tail reads them from memory, and a rewrite hands the end of
each long-term segment it stores to the cache. A shard with a high upload rate
wants 64 MiB or more. With `read_cache_size` at 0, each poll reads exactly its
bytes from the store and nothing it fetches is kept, but the shard still holds
what it uploads, in a fixed 64 MiB of its own. A geo peer's bytes are served
only while the node reads that peer, and never across a change of the cluster
that owns its root. The budget is shared by every partition of the shard.

A topic can set `read_cache_size` and `read_ahead` for itself, on a normal and
on a geo topic, and an update can change them without a restart. The topic's
`read_cache_size` is shared evenly between its partitions, and each share is a
limit on what that partition keeps within the cache of its shard, not a
reservation: a partition over its limit evicts its own blocks, and what a quiet
partition leaves unused is there for the others. A share below 8 blocks of the
node's `read_cache_block_size` keeps nothing. The topic's `read_ahead` replaces
the node's for its readers, and a partition reads ahead at most an eighth of
its share and an eighth of the cache of its shard. `0` turns either off for the
topic. Unset, each node applies its own
setting: only the cache of the shard bounds the topic's partitions, and they
read ahead the node's `read_ahead`. Neither can be reset. The fresh objects a
shard uploads are held for the polls at the tail whatever a topic sets. A
topic without `tiered_storage` accepts both, and they apply once its reads go
to the store. A shadow topic reads with the values that the geo topic it
shadows sets, see [Shadow streams](https://iggy.apache.org/docs/server/tiered-storage/#shadow-streams), and no client can set
them on it. The
counters `remote_read_block_hits_total`, `remote_read_block_misses_total`,
`remote_read_ahead_hits_total`, `remote_read_blocks_fetched_ahead_total`,
`remote_read_demand_bytes_total`, `remote_read_ahead_bytes_total`,
`remote_read_fresh_releases_total`, `remote_read_carried_bytes_total` and
`remote_read_limit_evictions_total`, the blocks and whole objects, such as a
segment's `.index`, that left because their partition was over its limit, and the gauges `remote_read_cache_bytes` and
`remote_read_held_bytes`, show what the cache of each shard does.

During state transfer, only the contiguous prefix of stored segments can travel
as chain records alone. That prefix includes segments already evicted from the
donor and segments still on disk whose remote copies pass the final version
check. A missing sparse index is acceptable if the donor verified that the
recorded log can rebuild it. At the first failed check, the donor sends the
available local log bytes for that segment and the segments after it. The
receiver needs the object store to read segments transferred as records alone.

Each partition of a tiered topic also has a manifest object,
`<prefix>/meta/<stream>/<topic>/<partition>/<created_revision>/manifest.bin`.
It lists the segments that the store holds, with their offsets, timestamps,
sizes and checksums, so a reader that has only the bucket can read the
partition. Such a reader takes only the segments that the manifest lists. Any
other object under the partition's prefix can belong to an upload that never
committed, or to a segment that retention removed. The partition's primary
writes it on each run of the message cleaner, when a segment was uploaded or
removed since the last one. The cluster reads its own manifests back only to
check a chain file it rebuilds, as the next paragraphs describe, and to fence
a deposed primary, and never takes a segment from one. The objects of a
removed segment are deleted only once the manifest no longer lists it, and
only up to the lowest offset a consumer or a consumer group stored on the
primary. While the offset file of one of them did not load at boot, the
primary deletes no object, since a peer may keep a segment for that offset.
Boot keeps such a file, torn or corrupt ones included, until a store or a
delete of its consumer replaces it, or until the partition retires its
consumer group. On a partition with peers, a primary that
holds such a file refuses a delete of that offset, since it has no entry for
it, so the consumer stores an offset first, or a primary that loaded the file
accepts the delete. The gauge `partition_consumer_offsets_stranded` counts
such files. The file of a consumer group that metadata deleted holds nothing
back once the partition retires that group, and the next boot after a
checkpoint that holds the retirement removes it. The files of groups managed
outside the server hold nothing back either.

The manifest names the primary that wrote it: the `cluster_uid` of the
cluster and the view of the partition's consensus group. A primary replaces
the manifest only over the one it read or stored last, with `If-Match` on its
etag, or creates it with `If-None-Match` when none is there. A new primary
reads the manifest once before its first put. A put that fails its condition
reads the manifest again: one of a later view of the same cluster means that
this primary was deposed, and it stores nothing more in its view. One of its
own or an earlier view of the same cluster is replaced. One of another cluster
lifetime, such as the one that an origin recovery retired, is replaced only
while the store identity object names this primary's cluster, as it does once
that cluster took the store over; otherwise the primary leaves it. A replace
takes three puts at most before the publish fails and waits for its retry. So
the put of a deposed primary that reaches the store late never replaces a
newer manifest.

Each replica of a partition of a tiered topic records its segments in the file
`remote.chain` in the partition's directory, which is the only local record of
the segments whose `.log` left the disk. A node that finds no chain file for
such a partition, when the directory held its history before, decides from
what is left on disk. A prepare WAL whose frontier an earlier process
published proves that history, even when the partition's initialization
record is gone, as on a disk restored from before it was written.

- If no segment `.log` is left, the node checks the local expiry record for
  this partition incarnation. It can recreate the empty successor when the
  record covers exactly the last offset of a full WAL checkpoint and the
  recovered WAL tail ends at that checkpoint. Otherwise it refuses the
  partition. The store alone cannot account for every acknowledged message.
- A consumer or a consumer group stored an offset below the truncation that
  metadata committed, the first `.log` starts above the offset after it, and
  the partition has a tiered floor or an `.index` or `.anchor` left without
  its `.log`: retention kept the segments that end above that offset, and
  only the chain recorded which of them left the disk. Without such a trace
  nothing left the disk, and the chain recorded none of them. An offset file
  that did not load counts as an offset below every `.log`. A replicated partition sets its
  files aside and rejoins by state transfer from a peer that kept its chain.
  It is not judged again while it waits for that transfer, so a restart sets
  nothing aside again. A partition with one replica goes on as the cases below
  decide. Once it has loaded, the node logs an error that names the partition,
  the lowest stored offset and the offset the partition serves from, when that
  consumer skips the offsets between them. While an offset file did not load,
  the error names the lowest offset among the files that loaded.
- The first `.log` starts at the first offset that retention kept, so nothing
  can be missing: the partition starts a new chain, as when a topic turns
  tiering on. Its segments at or below the tiered floor stay on disk until the
  floor repair described below finds them in the store.
- The first `.log` starts later, and the partition has no tiered floor and no
  `.index` or `.anchor` left below it, so nothing was evicted. Retention that
  ran before tiering took effect commits no truncation and leaves such a
  front, as when every replica restarts after the topic turns tiering on and
  before its first chain write, and so does a front that left the disk with
  the chain. The store holds nothing below it, so the partition starts a new
  chain. With one replica, the chain records that front as its trim point. A
  replicated partition withholds that trim point, as described below, since
  a truncation up to that front would reach every replica. A first `.log`
  whose first batch marks a gap that starts at or below the first offset that
  retention kept is the exception: a linked log can start after a gap and
  never held the offsets before it, so its chain records the trim point
  however many replicas it has.
- Otherwise the node rebuilds the chain from the store before the partition
  serves. It lists the partition's objects, reads the metadata of each segment
  from the first offset retention kept up to the first local `.log`, and
  follows each segment to the next one. Every segment it takes must start where
  the one before it ended, or past a gap that a local `.anchor` names, end at or
  below the tiered floor and below the first local `.log` and the segment the
  WAL checkpoint names, hold bytes, and agree with the manifest when it lists
  the segment. The largest timestamp is the one exception: two replicas can
  recover other ones for the same bytes, so the rebuilt chain keeps the larger
  of the two. A verified log can supply its missing index when read. If an
  index exists, it must contain at least one whole entry and no partial entry. The manifest is only a check: it can trail the
  store by a minute, so a segment it does not list yet is taken from the
  store. The trim point of the rebuilt chain is the truncation that metadata
  committed, so the rebuild drives no truncation and no delete. When
  retention removed the segment before a gap that an `.anchor` names, the walk
  starts past the gap, and the trim point is the offset before it.

The rebuild waits until the node passes the store identity check, and costs
one listing of the partition's objects, one HEAD of each segment it reads,
several at a time, and one read of at most the first 16 MiB of the manifest.
The reads run in the background, at most two partitions at a time on a shard,
as jobs of the demand fetch class, and the 16 MiB are held only while the
manifest is read. A failed HEAD of a segment the walk takes, or a store that
does not answer, makes the partition wait and read again later. A manifest
larger than 16 MiB is not decoded, and the rebuild goes on without checking
against it. A deletion of the topic does not wait for the store: a partition
that waits for it is retired like one recovery refused. A range of offsets
below the first local `.log` that the store does not account for refuses the
partition, and the log names it. A partition with one replica then stays down
with its files as they were and no new chain file. A replicated one sets its
files aside and rejoins by state transfer. Each shard exports
`partition_chain_rebuilds_total`, `partition_chain_rebuild_refusals_total` and
`partitions_awaiting_chain_rebuild`, the partitions that wait for the store.

A node that finds the chain file refuses the partition the same way when the
front starts more than one offset above the chain's trim point, or above a
segment that the chain records as sealed. The front is the first segment boot
recovers, and a segment that an eviction left in the store counts, so a
remote segment from offset 0 makes 0 the front even when the first `.log`
starts at 3. With no segment at all, the front is the offset after the WAL
checkpoint, where boot starts the active segment. Retention raises the trim
point, and an eviction records the segment as remote, before either unlinks a
`.log`, so a front above them left the disk some other way. A chain file that
records no trim point while the front starts above the first offset that the
committed truncation kept therefore records nothing below that front, and
retention left it before the chain existed. A replicated partition with such
history withholds the trim point of that front, as when its chain file is
lost, and is refused only when no segment is left, since retention never
removes the active segment. A first `.log` whose first batch marks a gap that
starts at or below that offset needs no trim point withheld: a linked log can
start after a gap, and a chain file that an older release created records no
trim point for it. A partition with one replica serves such a front, as it
does when its chain file is lost.

A replicated partition that withholds the trim point below its front serves
its log from there and records no trim point in its chain. Its peers may
still hold the offsets below that front, and a primary commits its chain's
trim point as a truncation of every replica. So while it is the primary, it
commits no truncation and sends no floor advance, which would declare those
offsets stored, and uploads nothing. It keeps that state across restarts and
leaves it once a committed truncation or the tiered floor covers the offsets
before its first segment. While a replica that is not in that state leads,
uploads run as usual and their floor advances apply here. When every replica
is in that state, or the one that leads stays in it, uploads wait until
retention of the tiered topic commits a truncation past that front, as when
the first segment expires. An operator can commit one at once with
`iggy segment delete <stream> <topic> <partition> 1`, which deletes the
oldest sealed segment of the primary on every replica.

Nothing compares a replica's front with the other replicas when its topic
turns tiering on. A replica that lost its first segments before then starts
a chain whose trim point is the offset before its first `.log`, and as the
primary it commits that trim point as a truncation, which removes the same
offsets from every replica. Before tiering is turned on for a topic, check
that the replicas of each partition start at the same offset.

The primary of each partition of a tiered topic checks once a day that the
store still holds the segments its chain records as stored, and once more each
time it becomes the primary, as after a restart. A pass checks the segments
stored when it started, and the ones stored later wait for the next pass. The
check sends one HEAD for the `.log` and one for the `.index` of each segment,
at most 64 segments a job, in the housekeeping jobs that wait for fetches and
uploads. Each shard runs at most 4 such jobs at once, and a partition that
finds them all running waits its turn behind the ones that found them running
before it. The check lists nothing and leaves the read cache alone. On the
`fs` backend a HEAD reads the first 8 KiB of the object's file, which holds
its header and can hold the first bytes of the segment. On the other backends
it reads no byte of the object. An object the store does not hold counts as
missing, and the `.index` of a missing `.log` is not asked for. A `.log` of
another size than the chain records, with another CRC32C than the one the
store computed when it took the upload, or with metadata that does not decode
or describes another segment than the chain records, counts as diverged, and
so does an `.index` that is not a whole number of entries. The metadata is
compared even when the CRC32C matches, as rebuilding a lost chain from the
store reads it. The largest timestamp in it is not, since a replica that
restarted can recover another one for the same bytes. A `.log` that differs
only there counts as verified, and the node logs a warning for it. The node
logs each diverged segment once as an error when it finds it, and once
more when a later check finds it as recorded again. It repairs, deletes and
fences nothing.

A store error is no finding, and the segment counts as neither missing nor
verified, unless the HEAD of the `.log` already showed a finding, which counts.
After a timeout, a 5xx answer or throttling, the next job asks for the segment
again, until 3 jobs in a row got no answer for it. The pass then goes on with
the next segments, and asks for it once more after the last of them. After any
other error, or when that last ask fails too, the next pass checks the
segment. A pass that left segments without an answer still ends and counts as
a pass. When the node fails the store identity check, the jobs in flight count
for nothing, and once it passes again each partition starts a new pass.

Each shard exports `partition_segment_verify_passes_total`,
`partition_stored_segments_verified_total`,
`partition_segment_verify_unanswered_total`, the jobs that got no answer for a
HEAD, and the gauges `partition_stored_segments_missing` and
`partition_stored_segments_diverged` over the partitions it leads, which drop
to 0 when it stops leading them. No provider computes a CRC32C again on a
HEAD, so the check compares what the store recorded when it took the object,
not the bytes it holds now: a byte that flips inside an object file of the
`fs` backend is not found.

On an S3 general purpose bucket, the server needs `s3:ListBucket` on the
bucket besides `s3:GetObject` for a HEAD of a missing object to answer 404.
Without it S3 answers 403, which the check takes for an error, not for a
missing object, so it finds no missing segment.

Each run of the message cleaner starts the next job of each partition's pass,
from the same request that starts its object deletes. A node with
`cleaner_enabled = false` in `[data_maintenance.messages]` checks no segment,
and its `partition_stored_segments_missing` and
`partition_stored_segments_diverged` stay at 0 whatever the store lost.

A replica evicts a segment only once its chain records a floor advance that
matches the segment, and it evicts in offset order. A segment at or below the
tiered floor can still lack that record: when a WAL checkpoint passed the
advance while the chain file failed its append, as on a full disk, and a
restart or a graceful stop followed, or under a new chain for a lost one. No
later advance covers it, so neither it nor any later segment would leave the
disk, and as the primary the replica would store no new manifest. So each
replica of a partition of a tiered topic checks such segments against the
store on each run of the message cleaner, once its chain records every
advance it applied and takes appends again. The check sends one HEAD for the
`.log` and one for the `.index` of at most 64 such segments a job, in the same
housekeeping jobs as the check above and under its limit of 4 jobs a shard. A
job of the check above goes first. A `.log` that the check above counts as
verified, beside an `.index` of a whole number of entries, proves the
segment stored: the replica records the advance in its chain, and the segment
leaves the disk as the topic's local retention says. Only the largest timestamp
in the metadata may differ. When the store's is the larger one, the replica
first records it in its chain and on the segment, and a later job checks the
segment again when its turn comes, so the segment never leaves the disk with
a largest timestamp below its newest message's. A primary whose upload finds
the segment already in the store with a larger largest timestamp records it
the same way before it sends the floor advance, so its own record carries it
before the advance lets the segment leave the disk. A replica that records a
segment by hashing its `.log` reads every batch header on the way and records
the largest batch timestamp when it is larger than the one boot recovered, so
the segment that an advance confirms by its hash leaves the disk with it. A
record that an older release wrote, or that a state transfer installed from
such a replica, keeps its value. A segment that the store lacks, or holds
otherwise, is logged as a warning and stays on disk. No node uploads a
segment at or below the floor again, so for it to leave the disk an operator
has to put back its `.log` with the segment metadata it was uploaded with,
and its `.index`. It is checked again once the floor moves, or else after
two runs, a wait that doubles with each job that gets such an answer up to
64 runs, so a segment put back later still leaves the disk of an idle
partition. Each segment waits from its own answer, and each job starts after
the last segment the job before it asked about and goes on from the first
such segment once it reaches the floor, so the first 64 of many such segments
do not fill every job, even when the floor moves on each run. A segment the
store does not answer for ends its job, so the next job starts after it and
asks for it again when it comes around to it, and a segment the store never
answers for holds back no other.
Boot never waits for the store for this.

A committed delete of a partition, or of the topic or stream that holds it,
queues the delete of the partition's objects in the memory of the metadata
primary. A restart, a change of the metadata primary, a full queue, or a change
feed that overflowed each leave those objects in the store, and nothing else
deletes them. So shard 0 of the caught-up metadata primary sweeps
the root of the store, while its node passes the store identity check
described below:

- It reads the revision that committed metadata reached and the partition
  incarnations it holds, then the store identity object, then lists every key
  under the prefix, in housekeeping jobs of at most 16 pages of 1,000 keys.
- It sorts the keys by partition incarnation: stream, topic, partition and
  the revision the partition was created at. An incarnation is an orphan when
  committed metadata holds no partition of it and its revision is not above
  the one the sweep read before the listing.
- It deletes an orphan only once full sweeps in a row of the same primary
  process found the same objects of it, by their number and the time the
  store gives the newest, for `[tiered_storage] orphan_grace`, 6 hours by
  default. The grace runs on the monotonic clock of the primary, from the
  start of the second of those sweeps, so neither a clock of the primary that
  is ahead of the store's nor a step of its wall clock shortens it, and a new
  object of the orphan starts it again.
- The delete goes through the same queue as a committed delete, in turns
  that each list at most 4 pages of the incarnation and give the delete slot
  back between them. Orphans take at most a quarter of the queue, so the rest
  stays free for committed deletes. Every turn checks committed metadata and
  the view of the primary, and reads the claim of the store identity object
  again: a turn whose claim names another cluster, sits in another object, or
  was committed at another moment deletes nothing. The first turns list the
  whole incarnation and delete nothing. The turns after them list it again
  and delete what each of them listed, in this order within the turn: every
  `.index` it listed, then every `.log` it listed. The manifest goes after the
  last of those turns, once its listing ended and every segment object it
  listed is gone, so the manifest is the last object of the incarnation to go.
  That turn deletes the manifest by its key even when the listing found none,
  so an unlink of the filesystem backend whose directory sync failed is made
  durable. A turn that finds a long-term segment, a geo topic object, or an
  object newer than the sweeps found or no newer than the claim ends the
  delete.
- The primary sweeps every hour, or every `orphan_grace` when that is shorter.
  `orphan_grace = "disabled"` turns the sweep off. A sweep that does not list
  the whole root, a store identity object that names another cluster, and a
  change of the metadata primary or of its view each drop what the sweeps
  found, so the count starts again with the next sweeps.

The sweep never deletes:

- A partition incarnation that committed metadata holds, or one created after
  the sweep read the revision of metadata.
- The data of geo topics: an incarnation with a long-term segment, or whose
  topic incarnation has a geo topic object, live or a tombstone, and any fresh
  object. The sweep of geo topics owns those.
- Anything under `<prefix>/meta/`, except the manifest of an incarnation it
  deletes, which goes last.
- The data of another cluster. The sweep runs only while the node passes the
  store identity check, and stops when the identity object it reads names
  another cluster.
- An incarnation with an object that is no newer than this cluster's claim of
  the prefix, the time the store gives the identity object, compared in whole
  seconds, as what a retired cluster left before a recovery. An object from
  the second of the claim counts as older than it, as a store can give a
  listing a finer time than a HEAD. A repair or a recovery that puts the
  identity object again moves the claim later, so objects that this cluster
  wrote before then count as older than the claim as well. The node logs such
  incarnations as a warning and leaves them to an operator.
- A key that is not the key of a segment object or a manifest.

Each shard exports `orphan_sweeps_total`, the sweeps that listed the whole
root, the gauge `orphan_incarnations`, the orphans the last sweep found,
`orphan_incarnations_deleted_total`, the gauge `orphan_objects_before_claim`,
the objects no newer than the claim of the incarnations the last sweep left to
an operator, and `orphan_identity_skips_total`, the sweeps and deletes that
stopped at a store identity object other than the one they expected. Only
shard 0 of the metadata primary moves them. A sweep costs a HEAD and a read of
the identity object and one listing request per 1,000 keys under the prefix,
fresh objects and the keys of other prefixes nested in it included. The delete
of an orphan lists the incarnation twice, and costs a HEAD and a read of the
identity object per turn, a listing of the key of its geo topic object per
turn that deletes and at the end of the first listing, a listing of the key
of its manifest at the end of each listing, and the deletes. It lists those
keys rather than asking for a HEAD, as a policy scoped to a prefix can refuse
the HEAD of an absent key.

Restoring metadata while tiered storage is in use is not supported. If
metadata is rolled back or restored under the same cluster id, the
incarnations of the history that was lost become orphans once the revision of
metadata passes theirs, and the sweep deletes them.

The `fs` backend keeps the objects in a directory. The `s3` backend keeps them
in a bucket on AWS S3 or on a store with its API, such as Ceph RGW or R2. With
an empty `endpoint`, it uses AWS in `region`. `url_style` picks whether the
bucket goes in the URL path or in the host name.

The `gcs` backend keeps the objects in a Google Cloud Storage bucket, which
`[tiered_storage.gcs]` names. It talks to the JSON API of GCS, never to its
S3 interoperability endpoint: GCS takes a create-only put as its own
`ifGenerationMatch=0` precondition and a replace of one object version as
`ifGenerationMatch` with its generation, and the server relies on both.
An empty `endpoint` is Google Cloud Storage. An emulator, such as
fake-gcs-server, takes its own URL and `auth = "none"`. On any endpoint but an
`https` one of Google, every object goes up whole, because an emulator
composes over an object whatever a create-only condition says. GCS takes one write
per second to one object name, so on `gcs` set `[geo]
consumer_offset_upload_interval` to `1 s` or more, or to `disabled`.

The `mock_s3` backend keeps the objects in the memory of the server, where
every shard reads them, and answers each call after the latencies of
`[tiered_storage.mock_s3]`. The server loses them all when it stops, so it is
for benchmarks and tests only.

Each shard bounds and retries the calls it sends to the store. A head, a
read, a listing or a delete that gets no answer within `request_timeout`, or
fails with a 5xx answer, throttling or a connection that broke or never
opened, is sent again after `retry_delay`, doubled up to `max_retry_delay`, up
to `max_attempts` in all. A create-only put whose body the node holds in
memory, a fresh object or a long-term segment, is sent again the same way,
and each of its requests counts, a second attempt too. The shard does not
upload a fresh object again after these attempts. An
overwrite, such as a topic object, or a conditional replace, such as a
manifest or a positions object, is sent
again at the transport layer only when its request never left the node, for example when the
connection was refused or the name lookup or TLS handshake failed. An attempt
that may have reached the store can land after a later put of the same
key and roll it back, so any other failure goes to the caller.

Positions objects use `IfAbsent` when the node has no ETag and `IfMatch` with the last stored ETag otherwise. After a failed condition, the publisher reads the object separately and merges hosted partitions that it neither leads nor refreshes in this round. Full rounds drop unhosted partitions. The publisher makes at most three conditional put attempts.

On the `fs` backend, a verified head adds one second per 64 MiB it may
scan, rounded up. A combined log and index check also budgets the index read.
It gets another window when it has verified new log bytes since the previous
window began. Time queued for a scan counts toward the caller's first window.
Version HEADs have separate slots from full scans.

Every attempt of one put carries the same `put-id` entry in the object's user
metadata. An attempt at a create-only put,
a fresh object or a long-term segment, is given up when the store takes no
64 KiB piece of its body for `put_attempt_stall_timeout`, 1 second by default,
or gives no answer for `put_attempt_answer_timeout`, 5 seconds by default,
after the last piece. A create that lands late finds the object and stores
nothing. An attempt at an overwrite or conditional replace, such as a manifest
or a positions object,
waits `progress_timeout` in both cases instead, because one cut early could
land after a later put of other bytes. When the store refuses a create-only
put after an attempt that may have reached it, the shard reads the object's
metadata, and the put counts as stored when the object carries the put's id,
its size and its CRC32C. A store that keeps no CRC32C has the bytes read back
for it. Otherwise the refusal
goes to the caller, which runs its own check. A put that streams a sealed
segment from its file is sent once, and fails when the store takes no piece of
it, or gives no answer after the last piece, for `progress_timeout`. On the
`fs` backend, where a slow put means a busy volume of the node, every attempt
waits `progress_timeout` in both cases and gets no second attempt.

A create-only put whose body the node holds in memory, such as the upload of a
fresh object that producers wait for, gets a second attempt on another
connection once it has run for `second_attempt_after` plus
`second_attempt_after_per_mib` for each MiB of its body, 300 ms plus 60 ms by
default. The first attempt to store the object wins, and the other is dropped,
which cancels its request. A store that took the dropped attempt whole
refuses it, because the object is there by then. At most
`jobs.second_attempts` run at once on a shard, and they take no slot of
`jobs.fresh_uploads`. `second_attempt_after = "disabled"` turns them off. An
overwrite never gets a second attempt, because a dropped attempt could land
after a later put of other bytes. Each shard exports
`object_store_put_retries_total`, `object_store_put_second_attempts_total`,
`object_store_put_second_attempt_wins_total` and
`object_store_put_own_objects_found_total`.

A long-term segment of at least twice `part_size`, 8 MiB by default, goes up in
parts on the `s3` and `gcs` backends. Every other put goes whole, such as a
fresh object that producers wait for. Up to `jobs.parts_in_flight` parts go
side by side over all the uploads of a shard, and an upload with no part in
flight always sends one, and a part that waits takes the first slot that comes
free. Each part is sent again after a failure as a put is, with the same
bytes, so no part needs a check. A part gets no second attempt beside its
first, because the one that loses could land after the object exists. Then
one request creates the object whole and create-only, with the user metadata
and the CRC32C of the whole object, which the store checks. On `s3` the
upload is a multipart upload with a full object CRC32C, and the completion
carries `If-None-Match: *`. A completion that S3 refuses for a conditional
conflict starts a new upload with every part. On `gcs` each part is a
temporary object under `<prefix>/meta/uploads/<put-id>/`, created only where
none is, so an attempt that lands late replaces nothing. GCS ignores a CRC32C
in a compose, so a compose joins the parts into a temporary composite first,
the node compares the CRC32C that it reports, and only then does a compose
with `ifGenerationMatch=0` create the object from it. After the object has its
answer, the node deletes every version of the temporary objects within
`request_timeout`. Only an `https` endpoint of Google takes uploads in parts.
GCS composes at most 32 parts, so a
part takes at least a 32nd of its object there. On GCS, a bucket with soft
delete on keeps deleted objects billable for its retention, 7 days by default,
so each long-term segment stored in parts is billed about twice for that time.
Turning soft delete off on the bucket, or `part_size = "0"`, avoids it. The
completion is sent again after a failure, and the object under the key settles
a completion that may have reached the store, as for a put. An upload that ends
without its object is aborted, and one that runs past half of
`abandoned_upload_grace` gives up.
A store that refuses multipart uploads or the full object checksum as not
implemented, at the begin or at the completion, makes the node put every object
whole from then on, and the node
logs that once. Each shard exports `object_store_parts_uploads_total`,
`object_store_parts_uploads_completed_total`,
`object_store_parts_uploads_aborted_total`, `object_store_parts_fallbacks_total`
and `object_store_parts_sent_total`.

The merged segments that the node builds from its copy of a geo peer share the
slots of `jobs.parts_in_flight` for their part copies.

A crash or a cancelled put can leave an upload in parts behind: the parts of an
S3 multipart upload, which S3 keeps and charges for until it is aborted, or the
temporary objects of a GCS upload. Shard 0 of the caught-up metadata primary
removes the ones that began more than `abandoned_upload_grace` ago, 1 hour by
default, every hour or every grace when that is shorter. It sweeps only while
its node passes the store identity check, and only once the identity object it
reads names this cluster. On `s3` it lists the multipart uploads under the
prefix and aborts the old ones whose keys this cluster builds, and on `gcs` it
deletes every old version of the temporary objects, by the store's clock. Each
request of the sweep waits at most `request_timeout`, and one that gets no
answer leaves its upload for the next sweep, which goes on from where the last
one stopped. The grace protects a live upload on another
shard or node: an upload gives up at half the grace, and the other half covers
the skew between the clocks. `abandoned_upload_grace = "disabled"` turns the
sweep off, and an upload in parts then has no deadline. The grace is at least
30 minutes, so its second half takes the 15 minutes of skew that S3 accepts.
On `s3` the sweep, and the abort of an upload in parts that fails, need
`s3:ListBucketMultipartUploads` on the bucket (`arn:aws:s3:::<bucket>`) and
`s3:AbortMultipartUpload` on its objects (`arn:aws:s3:::<bucket>/*`), besides
`s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` and `s3:ListBucket`.
Without them the sweep removes nothing and logs why, and S3 keeps charging for
the parts of every abandoned upload. A bucket lifecycle rule that aborts
incomplete multipart uploads is the alternative.

The `s3` backend signs each request with the first credentials that the node
has, in the order of the AWS SDKs:

1. The static keys `access_key_id` and `secret_access_key`.
2. Web identity: the token in `AWS_WEB_IDENTITY_TOKEN_FILE`, which STS
   exchanges for credentials of `AWS_ROLE_ARN`. EKS sets both variables for a
   pod with a service account role. `AWS_ROLE_SESSION_NAME` and
   `AWS_ENDPOINT_URL_STS` change the session name and the STS URL.
3. The role of the EC2 instance, from its instance metadata service.
   `AWS_EC2_METADATA_DISABLED=true` turns this source off, and
   `AWS_EC2_METADATA_SERVICE_ENDPOINT` moves the service.

The node fetches temporary credentials once and shares them with every shard.
It fetches new ones 5 minutes before the old ones expire. If a fetch fails,
the node keeps the credentials that it has and tries again. The first retry
comes after 1 second, and the wait doubles up to 1 minute. If the source
refuses the first fetch,
for example because the role does not trust the token, the server does not
start. If the source does not answer at boot, the server starts without
credentials and keeps trying. No log line shows a key or a token.

With `auth = "auto"`, the `gcs` backend sends an access token from the first
source that the node has, in the order of Google's application default
credentials:

1. The service account JSON key file that `service_account_key` names. The
   node signs a JWT with its key and exchanges it at the key's `token_uri`.
2. The key file that `GOOGLE_APPLICATION_CREDENTIALS` names.
3. The metadata server of the Compute Engine instance or the GKE node, which
   on GKE with Workload Identity hands out the token of the pod's service
   account. `GCE_METADATA_HOST` moves it.

Only `service_account` key files work. A file that cannot be read or holds no
RSA key stops the boot. The token reaches every shard and is refreshed as the
`s3` credentials are. The service account needs the Storage Object User role
on the bucket.

At boot the server reads the store identity object `<prefix>/meta/identity`
once. Startup stops if the bucket is missing, credentials are rejected, or
the store ignores a condition on a PUT or DELETE. If the store does not answer within
`request_timeout`, or 5 seconds at most, the server starts with the
`object_store_unreachable` gauge at 1. The store identity check judges any
other answer.

Fresh objects, segment uploads, the store identity object and recovery records
are all written create-only, so of two writers that race on one key only one
wins. A store that takes `If-None-Match` and overwrites anyway breaks that for
all of them. The manifest of each partition is replaced with `If-Match` on the
etag its primary read, as described above, and a store that takes `If-Match`
over another etag lets a deposed primary replace a newer manifest. Some
S3-compatible stores decide `If-None-Match` and ignore `If-Match`. So the
bucket must decide both: refuse a create-only put over an existing object,
refuse a put with `If-Match` on an etag that the object does not have, and take
one on the etag that it has. On S3 that is `If-None-Match: *` and `If-Match`,
on GCS `ifGenerationMatch`, and the `fs` backend decides both itself.

Once the identity object holds this cluster's id, each node checks the store
before its first upload, under a probe key of its own,
`<prefix>/meta/probes/<replica_id as two hex digits>`, and never over the
identity object. It deletes what an earlier check left there, creates the
object create-only, which the store must take, creates it again, which the
store must refuse, puts with `If-Match` on an etag that differs from the
object's in its last character, which the store must refuse, and with
`If-Match` on the object's own etag, which the store must take. The probe
then tries a conditional DELETE with a stale ETag (generation on GCS).
A precondition failure or an explicit unsupported result from the backend
passes the check. S3 and GCS treat HTTP 501 as temporary unavailability:
the node starts and retries the check before its first upload. A store that
deletes the object despite the stale condition fails the check. The probe
cleans up its key. If a store violates a condition, the node runs no uploads
or object deletes and logs the settings to fix. A refusal that
meets another write of the probe key, such as a late put of a check that timed
out, does not fail it, and the check runs again. The rule is the same for
tiered and geo topics, because both publish their manifests the same way. At
boot the probe runs the same checks when the identity object is already there,
and a store that does otherwise stops the boot. The `fs` backend uses
`<prefix>/meta/probes/.iggy-mutations.lock` for all probe keys.

The store identity object claims the prefix for one cluster. Before the first claim, the lowest numbered metadata voter that stays after any pending voter change is responsible for the claim. After that, metadata names the owner. The designated voter writes the object only while it is the caught-up metadata primary and no topic keeps data in the store. Tiered topics and topics whose partitions place batches both keep data in the store.

If the key already holds an object, the write fails. Each node reads the object back through its own store every minute, or every 5 seconds while the object is missing or the store does not answer. While the object names the node's own cluster, the node runs uploads and object deletes.

While another voter leads metadata, no node claims the prefix, and each node logs the voter it waits for. Nothing moves the metadata leadership to that voter. `iggy cluster metadata` shows the leader. Restart the leader, and the next voter takes over. Repeat until the voter named in the log leads.

A restart takes a vote away, so check before each one that the cluster can spare the leader. In a group of three voters with one down, stopping the leader costs the quorum.

Run `iggy cluster maintain <id>` for the leader first. Maintenance hands its metadata leadership to another voter, so skip the restart if the voter named in the log leads now. Otherwise read `iggy cluster operation --operation-id <operation>` from the metadata primary right before the stop. Stop the node only on a current assessment for it with `placement.stop.safe` set to true.

After the node is back and every voter is ready, close the window with `iggy cluster cancel <operation>`. See [Stop a node](https://iggy.apache.org/docs/sdk/cluster-placement/#stop-a-node).

If the owner already claimed the prefix and another node reports it missing, check that both nodes reach the same store and prefix.

Each shard exports two gauges for its node:

- `object_store_identity_verified` is 1 while the node passes its check. It is
  0 until the designated voter claims the prefix, and while the object is missing or names
  another cluster.
- `object_store_unreachable` is 1 while the store does not answer the check. A
  node that passed keeps passing through an outage.

Uploads that fail on a store that answers the check show in
`partition_segment_upload_lag_seconds`, not in these gauges. It is the age of
the oldest sealed segment that a partition still has to upload, taken once per
pass of the segment cleaner (`data_maintenance.messages.interval`). A shard
spreads the uploads of its partitions over most of the time in which they fill
their next segments, so under a steady load the gauge rises to an estimated
80 % of that time and falls back. It stays far below that on a shard that takes
few writes, because uploads read at least 16 MiB/s. A value that keeps rising
means that uploads are behind.

The object holds two lines of text, and each line ends with a newline:

```text
iggy-store-identity 1
cluster_uid 0123456789abcdef0011223344556677
```

`cluster_uid` is 32 lowercase hexadecimal digits. When the result of its check
changes, each node logs its own `cluster_uid`. No node writes the object again
once a topic keeps data in the store.

With the `fs` backend, the object is the file `<path>/<prefix>/meta/identity`.
Copy it once a node logs that the object store root belongs to this cluster. If
the file is lost or damaged later, put the copy back. A hand-written file does
not work, because `fs` keeps a header before the body of each object file. A
node that finds a wrong file still boots, but it runs no uploads or object
deletes until the right file is back.

With the `s3` and `gcs` backends, the object is the key `<prefix>/meta/identity`
in the bucket. If it is lost or damaged, write the two lines back under that
key with any client of the store, such as `gcloud storage cp`. Each node logs
the `cluster_uid` to write.

A node logs that the object names another cluster when:

- Another cluster uses the same prefix. Give this cluster another `prefix`.
- This cluster's metadata was rebuilt, which gives it a new `cluster_uid`. The
  objects under the prefix belong to its earlier lifetime. Give the cluster
  another `prefix`, or delete every object under the prefix, and the owner
  claims it again. A cluster rebuilt after every node lost its disk can
  instead take back the geo topics of its earlier lifetime with
  `[geo] recover_cluster_uid`, as [Recover an origin that lost its
  disks](https://iggy.apache.org/docs/clustering/geo-topics/#recover-an-origin-that-lost-its-disks) describes.
- The object holds bytes that no cluster wrote. Put the `fs` copy back, or
  write the two lines again on `s3` or `gcs`.

Give every node the same store and the same prefix. The check cannot tell every pair of stores apart. For example, the owner reaches an empty store and the other nodes reach a store with an earlier claim of the same cluster. Then every node passes its check. Until a topic keeps data in the store, the owner retries a failed check and can claim an empty mount point if its `fs` mount drops.

## Geo peers

[Geo topics](https://iggy.apache.org/docs/clustering/geo-topics.md) is the operator guide: what a geo topic
guarantees, how to set up two clusters, how clients use them, the delays, what
is lost when a datacenter fails, and the limits of this version. This section
and the two after it are the reference for the parts it builds on.

The `[geo]` section of `config.toml` names this cluster among the datacenters
and lists its peers: the other clusters whose stores it reads.
`origin` is the name of this cluster. Shadow stream names and the objects that
this cluster publishes for its peers carry it. An origin name holds 1 to 32
lowercase letters, digits and `-`. It starts with a letter and does not end
with `-`. A cluster with peers needs an origin.

Each `[[geo.peers]]` table gives the peer's `origin` and the keys of the peer's
`[tiered_storage]` store: `backend`, `prefix`, `path` for `fs`, `bucket`,
`region`, `endpoint` and `url_style` for `s3`, and a `[geo.peers.gcs]` table
for `gcs`, with the keys of `[tiered_storage.gcs]`. A cluster reads at most 16
peers.

`keep_copy = true` in a peer's table makes this cluster copy each long-term
segment that the peer publishes into its own store, under
`<prefix>/meta/peers/<origin>/`, as soon as it reads the manifest that lists
it, and serve the peer's shadow topics from that copy alone: a shadow serves a
segment once it is copied, and keeps serving the copy while the peer's region
is down. It is off by default. `keep_copy_topics` limits the copy to some of
the peer's topics, as `"<stream>/<topic>"` or `"<stream>/*"` with the names the
peer gives them. Empty, the default, copies every topic. The [geo topics
guide](https://iggy.apache.org/docs/clustering/geo-topics/#keep-a-copy-of-a-peer) describes what it copies, what
it costs and what it does not cover. Each shard exports, per peer, the
segments its copies stored and the bytes they read from the peer's store
(`geo_peer_copied_segments_total`, `geo_peer_copied_bytes_total`), the merged
segments built inside this cluster's store from the copies of their sources
(`geo_peer_composed_segments_total`, `geo_peer_composed_bytes_total`) and
those copied from the peer instead (`geo_peer_compose_fallbacks_total`), the
passes that stopped early
(`geo_peer_copy_failures_total`), the segments served from the peer because
they waited 30 seconds for their copy
(`geo_peer_copy_exposed_segments_total`), the copied
objects it deleted
(`geo_peer_copy_deleted_objects_total`), and the segments its copies still lack
(`geo_peer_copy_behind_segments`).

An `s3` peer signs with its static keys `access_key_id` and
`secret_access_key` when both are set. The printed configuration never shows
them. Without them, it takes the node's credentials in the order of the `s3`
backend: web identity, then the role of the EC2 instance. That role needs
`s3:GetObject` and `s3:ListBucket` on the peer's bucket. Web identity calls STS
in the region of `[tiered_storage]`, or in the peer's region when that is
empty, unless `AWS_ENDPOINT_URL_STS` is set.

With `role_arn`, an `s3` peer signs with the credentials of that IAM role,
usually one of the peer's AWS account. The node fetches them from STS with
`AssumeRole`, signed with the credentials above, in the peer's region unless
`AWS_ENDPOINT_URL_STS` is set, and refreshes them before they expire.
`external_id` is the `ExternalId` that the role's trust policy asks for. The
printed configuration never shows it. Both keys are refused on `fs` and `gcs`
peers. With `keep_copy`, the node reads such a peer's segments with the role and
writes them to its own store, never copying them inside the store.

A node on which neither source can be chosen does not start: it has no web
identity variables and `AWS_EC2_METADATA_DISABLED` is `true`. A node that
chooses a source which then hands out nothing does start, for example an
instance with the metadata service on and no role attached, or a role that
refuses the token. Its refresher keeps fetching, each failure is logged under
the peer's name, and the peer stays unreachable until a fetch succeeds.

A `gcs` peer takes its token as the `gcs` backend does. The boot never waits
for a peer's first credentials or token. Stores that take the same role from
the same service share one refresher, so an `s3` peer without keys signs with
the credentials of the `s3` backend when both take one role, and several such
peers make one exchange between them.

The server never writes to a peer's store. Each shard reads a peer through a
store that refuses every put, conditional create and delete before the request
leaves the node. Read-only credentials are therefore enough. Each shard runs
one tier service per peer, with the timeouts and job caps of
`[tiered_storage]`. A slow peer takes no job slot of another peer, and one of
this cluster's store only while a copy of `keep_copy` streams through the node,
see [Following peer manifests](https://iggy.apache.org/docs/server/tiered-storage/#following-peer-manifests).

When the node starts, shard 0 reads each peer's store identity object,
`<prefix>/meta/identity`. After that it reads the object every minute. While the node
reads nothing from the peer, or the peer's store does not answer, it reads the
object every 5 seconds.

Each check compares the cluster that the object names with the clusters that
committed metadata recorded for the peer: the ones its shadow streams came
from, and for a retired peer the ones its retirement kept. The node reads the
peer when the object names one of them. While metadata holds no shadow stream
of the peer, the node takes the first cluster that the object names. When the
object names another cluster, the node follows the recovery records under the
peer's root, `<prefix>/meta/recovery/<cluster_uid>/record`, from a recorded
cluster. A cluster that a recovery rebuilt from the store of a recorded one
writes such a record, so the node reads the peer as that successor. The node
reads a record only in this case, and once for each cluster that it finds.
A check reads a few records at most, and the next check, 5 seconds later,
goes on where it stopped, until the records end or lead back to a cluster
that it read. Until the records prove the cluster, also while the store does
not answer the read of a record, the node reads nothing from the peer. The
node keeps what it found in memory only, so after a restart it judges the
object again against what metadata recorded.

When metadata changes the clusters that it records for the peer, and the
cluster that the node reads is neither one of them nor a successor that the
records proved, the node stops reading the peer and checks it at once.

A pass that commits what it read of a peer, the manifests of its partitions or
the positions of its groups, reads the identity object before its other reads
and after them. It commits what it read only when both reads name the cluster
that the node reads the peer as. Otherwise it commits nothing, and asks shard
0 to check the peer within a second, so the polls of the peer stop too.

Only a configuration that can never work stops the boot, for example a prefix
that is not a usable key prefix. A peer whose store does not answer never stops
the boot and never delays local traffic.

Each shard exports two gauges for its node per peer, labelled with the peer's
`origin`:

- `geo_peer_identity_verified` is 1 while the node reads the peer. It is 0
  until a check reads the peer's identity object, and while the object is
  missing, refused, changed or names a cluster that metadata did not record.
- `geo_peer_unreachable` is 1 while the peer's store does not answer the check.
  A node that verified the peer keeps reading what the store returns.

A node logs that the identity object of a geo peer no longer names the cluster
that it read first. From then on, the node reads nothing from the peer until it
restarts. This happens when:

- The peer's metadata was rebuilt, which gives the peer a new `cluster_uid`.
  Its stream, topic and partition ids start again, so the objects under its
  prefix belong to another history.
- The peer's entry in this file now points at the store of another cluster.
  Correct the entry.
- The object holds bytes that no cluster wrote. The peer's operator puts the
  object back, as the tiered storage section describes.

Before you restart the node, find out which cluster owns the peer's prefix now.
After the restart, the node reads the peer only if the cluster that it finds
then is one that its shadow streams of the peer came from, or a successor that
recovery records prove.

A node logs that the root of a geo peer is claimed by a cluster that its
shadow streams did not come from when a check finds such a cluster and no
recovery record leads to it. It names the recorded clusters and the one it
found, and reads nothing from the peer. This happens when the peer's entry
points at the store of another cluster, or when the peer's metadata was
rebuilt without a recovery. Correct the entry, or retire the origin when the
cluster that the shadow streams follow is gone. The next check after metadata
changes what it records of the peer judges the object again.

A node also reads nothing from a peer whose identity object names this cluster.
Then the peer's store and prefix are this cluster's own.

## Geo topic objects

The cluster publishes one object for each of its geo topics in its own
`[tiered_storage]` store, under
`<prefix>/meta/topics/<stream_id>/<topic_id>/<created_revision>`. A peer reads
these objects to find the geo topics of this cluster. One listing of
`<prefix>/meta/topics/` finds all of them. An object holds the origin, the
`cluster_uid`, the stream and topic names and ids, and the partition count. It
also holds the compression algorithm, the largest message size, the retention
limits, the geo mode, and the `read_cache_size` and `read_ahead` that the topic
sets.

The caught-up metadata primary stores the object of a new geo topic within
about a second of its creation. When the content of the object changes, for
example after a stream rename or an update of the topic's read cache settings,
it stores the object again. The primary of each
partition of a geo topic reads the object before it takes messages, and again
after each change of primary. Until then, the partition refuses messages with
`TransientNotAccepted`, which the SDKs retry. A store that does not answer
therefore delays the first messages of a new geo topic, but the topic stays.

When a client deletes a geo topic, the metadata primary replaces its object with
a tombstone. A tombstone tells the peers that the topic is gone. The primary
lists the topic objects once a minute. The grace is the topic's own
`tombstone_grace`, which its object records, or else `[geo] tombstone_grace` (24
hours by default). After the grace, the primary deletes the segments and
manifests of the topic, and then the tombstone. The tombstone records the time
of its write. A restart or a new metadata primary therefore does not restart the
grace.

## Shadow streams

A cluster serves the geo topics of each peer that it reads as shadow streams.
A shadow stream is named `__shadow_<origin>_<stream>`, after the peer's origin
and stream name. It holds the geo topics of that peer stream, with the peer's
topic ids and partition ids. The normal topics of the peer stream do not
appear. The partitions of a shadow topic keep none of the peer's messages on
this node's disk. They read the peer's log from the peer's store, as the
manifests that they committed list it: see
[Following peer manifests](https://iggy.apache.org/docs/server/tiered-storage/#following-peer-manifests).

Every 5 seconds, the caught-up metadata primary lists the topic objects of each
peer. It reads each new object, and it reads a known object again every 30
seconds. Then it proposes each change through the metadata consensus of this
cluster, one operation at a time, so every node holds the same shadow streams:

- A live object of a new peer stream creates its shadow stream.
- A live object adds its topic to the shadow stream.
- A renamed peer stream renames its shadow stream.
- The primary detaches a store-backed shadow after a second read confirms the tombstone. That read must start at least one minute after the first read completes. The local `tombstone_grace` starts at the tombstone's timestamp.
- If complete listings confirm two minutes of absence from the store, the primary removes an attached or detached store-backed shadow even before detachment or the end of local grace. A `geo_link` shadow keeps its local log for its full local grace period.
- A shadow stream without topics and without live objects is removed.
- A shadow topic takes the `read_cache_size` and `read_ahead` that its live
  object sets, at its adoption and after each change, and a key that the
  object does not set is unset on the shadow topic too. The values stay as the
  peer set them: each node bounds them to its own cache as it does for any
  topic. While the peer's store does not answer, and after its origin retired,
  a shadow topic keeps the last values it took.

A read of a shadow stream, alone or in a listing, reports the read-only key
`shadow_origin` with the peer's origin, and no other stream carries it. Every
SDK has a typed getter for it, and `iggy stream list` shows it in the Origin
column. A read of a shadow topic reports `topic_type` as `geo` and the
`geo_mode` of the peer's topic, although the topic is stored as a normal one.
`iggy topic get` shows the type, the mode and, in a shadow stream, the origin
of a topic.

Clients read a shadow stream like any other stream. Consumer groups, consumer
offsets and permissions work on it, and its positions stay in this cluster. A
client cannot write to a shadow stream or change it. The server refuses these
requests with `ShadowStreamReadOnly` (1021): a send, a topic create, update or
delete, a partition add or delete, a segment delete, and a stream update or
delete. A stream create or rename to a name that starts with `__shadow_`
returns `InvalidStreamName` (1013).

If a stream of this cluster already has the name of a shadow stream, the
server logs it and adopts nothing for that peer stream. Rename the stream to
let the peer's topics in. A peer stream whose shadow stream name is longer than
255 bytes is also logged and skipped.

A shadow topic is stale while the peer's store does not answer, or while the
node reads nothing from the peer. A stale topic serves what it holds. The
primary removes no stale topic, except one whose grace ended. The gauge
`geo_shadow_topics_stale`, labelled with the peer's `origin`, counts the stale
shadow topics on the metadata primary.

A peer with a link gives its `geo_link` topics through the link, and its
`geo` topics through its store. The primary lists the peer over the link
every 5 s, after the link proved to reach the peer, and plans those topics
the same way. A topic is detached only after a read over the link confirmed
it gone or created again, never after a failed listing, and removed after
the local `[geo] tombstone_grace`. A peer without a link whose store holds
`geo_link` topics still has them adopted, and the gauge
`geo_shadow_topics_unlinked` counts them. `geo_link_state` and
`geo_link_identity_mismatches_total` report the link. See
`docs/GEO_TOPICS.md`.

If the identity object of a peer names another cluster than the one that the
shadow streams came from, the server logs it. It leaves those shadow streams
as they are, unless the node reads the peer as the successor that recovery
records prove of the only cluster that metadata records of the peer. Then the
shadow streams follow the successor's topic objects, and a stream of the
successor without a shadow stream gets none.

An operator retires a peer whose datacenter never returns with
`iggy geo retire <origin>`, or `POST /geo/origins/{origin}/retire`, which needs
root or the global `manage_servers` permission. The retirement commits through
the metadata of this cluster and cannot be undone. From then on, the nodes send
the peer's store only the reads of polls, and after each start one read of its
identity object, which the polls wait for. A node serves no poll of a retired
peer whose identity object names a cluster that the retirement did not record,
unless a recovery record leads to it. Each shadow partition of the peer
drops the segments that the retention of its topic in the peer removes, and the
primary removes each shadow topic once that `message_expiry` passed since the
retirement, then each empty shadow stream. A client may delete the shadow
streams and topics of a retired peer. See
[Retire an origin](https://iggy.apache.org/docs/clustering/geo-topics/#retire-an-origin).

## Following peer manifests

The primary of each partition of a geo topic publishes a manifest of the
partition's segments in its cluster's store, under
`<prefix>/meta/<stream_id>/<topic_id>/<partition_id>/<created_revision>/manifest.bin`.
A shadow partition serves the segments in its last applied manifest at
the peer's offsets.

Every `[geo] manifest_poll_interval` (5 seconds by default), shard 0 of each
node lists `<prefix>/meta/<stream_id>/` of each peer stream that a shadow
stream serves. It does so only for the shadow partitions whose primary this
node is. The listing gives the etag of each manifest. When the etag of a
manifest differs from the one that the shadow partition committed, the shard
that owns the partition reads the manifest. The partition's primary checks the manifest
against what the partition holds and commits it through the partition's
consensus. A command lists only the segments that changed, and a large
catch-up takes several commands. A replica records an advancing manifest
floor in its partition superblock before exposing the new range. Pending
advances can share a write. After a restart, the replica can refuse polls
with `TransientNotAccepted` until replay restores the manifest covering
the recorded offset.

The manifests are all that a node reads of a peer's partitions, apart from
the segments that polls read: it reads none of the peer's fresh objects. A
message reaches a shadow topic after the peer publishes its segment and
this cluster commits the manifest and records the new offset. See the
[delays](https://iggy.apache.org/docs/clustering/geo-topics/#delays).
A shadow partition never serves an offset past the end of the last segment
that the manifest it committed lists.

The listings and the reads of the manifests go to the peer's own tier service,
in its housekeeping class. A slow or unreachable peer therefore holds none of
them in a job slot of this cluster's store, nor in one that a poll of a shadow
partition waits for. The copies that `keep_copy` makes are different. One that
streams through the node holds a slot of `[tiered_storage.jobs] peer_copies` in
the peer's service while it reads, and a slot of `jobs.uploads` in the service
of this cluster's store while it puts what it reads. While a peer answers
slowly, such copies can hold every upload slot of a shard, and the shard's own
segment uploads wait for them.

After a failed listing, the node doubles the wait before the next attempt, up to a minute. If a live store-backed shadow poll cannot find a segment in the origin's store, the node can list that peer stream sooner once until a post-miss listing settles. A missing local copy does not trigger a refresh.

The server refuses a manifest that goes back, names another partition
incarnation or does not check. The shadow partition keeps what it holds. Once
the etag of that manifest changes, the server reads it again. Each shard
exports these metrics per peer, labelled with the peer's `origin`:

- `geo_peer_manifest_requests_total` and `geo_peer_manifest_failures_total`,
  with a `request` label of `list` or `get`, count the requests to the peer's
  store and the ones that failed.
- `geo_peer_manifests_refused_total` counts the refused manifests. Alert on
  any increase.
- `geo_peer_manifest_commands_total` counts the commands that committed
  manifests.
- `geo_peer_manifest_listed_seconds` is the Unix time of the last listing that
  succeeded, on shard 0.
- `geo_shadow_partitions_behind` counts the shadow partitions whose committed
  manifest is behind the peer's. `geo_shadow_manifest_lag_seconds` is the
  time since the furthest behind of them fell behind.

## Consumer group positions

The consumer groups of geo topics and shadow topics carry their positions to
the other datacenters, through the buckets. A group is known across
datacenters by its name on the topic. The group `billing` of the geo topic
`orders/payments` of `dc-a` and the group `billing` of the shadow topic
`__shadow_dc-a_orders/payments` of `dc-b` read the same log, and share one
position on each of its partitions.

Plain consumers and the external offsets of groups carry their positions in
the same way. A plain consumer is known by its id, the number its client sets
or the hash of its name. External offsets are known by their group's name, and
are apart from the offsets that the group stores as itself. The Kafka gateway
keeps the offsets of the Kafka group `billing` as the external offsets of the
group `kafka.cg.billing`. It creates that group at its first commit to a topic.
So a read of a missing group's external offsets answers by its name, from
another datacenter's position. Neither has members, so the member check
below does not hold them back: a log is read under one of their names in one
datacenter at a time.

A position is a reset counter and an offset. Of two positions the one with
the higher reset wins, and within one reset the higher offset. A group that
stores an offset below the one it had, or deletes its offset, moves its
reset one up, so the move backwards wins over the higher offsets that the
other datacenters still hold. The positions of each partition live in a
state machine of the partition and commit through its consensus.

Every `[geo] positions_publish_interval` (1 second by default), each node
folds what its groups committed on the partitions it leads into their
positions and stores, in its own bucket, one object for each log in which it
leads a partition:
`<prefix>/meta/positions/<origin>/<stream_id>-<topic_id>-<created_revision>-<replica>`,
where the origin and the ids name the log as its origin does. Only the
partition's primary publishes it, as only the primary uploads its messages:
groups commit at the primary, and the backups commit the same positions. A
node stores an object only when the positions of a partition it leads
changed, when a followed partition it previously stored saw a higher reset or
a forgotten entry, or when it stops hosting a partition. It keeps hosted
partitions it stopped leading as it last stored them until a reset or drop
refreshes them, removes partitions it no longer hosts on full rounds, and
deletes its object when no hosted partitions remain or when the cluster no
longer holds the log. A new primary stores the partition at its first round.

A `StoreConsumerOffset` that a consumer sends itself, with a quorum ack, on a
geo or shadow partition, commits as any other and is answered only once the
node's object of the log holds the position it stored. The consumer is a
group, the external offsets of a group, or a plain consumer. The node's
round shard then runs a round of that topic between the periodic ones: the
primary folds the commit, and the node stores the object. The round shard,
which runs the periodic rounds too, is the lowest shard that owns
partitions: shard 0, or shard 1 when
`[cluster.coordinator] skip_shard_zero_for_partitions` keeps the partitions
off shard 0. Only it and the shards above it take part in a round, so with
that setting no round waits for shard 0. A client connected to shard 0 still
gets its reply through that shard. A stall of shard 0 longer than the
metadata freshness limit `K` (8 seconds by default, see
[Metadata freshness and counters](https://iggy.apache.org/docs/server/tiered-storage/#metadata-freshness-and-counters)) still
makes every shard of a multi-replica node refuse new stores with 58
(`TransientNotAccepted`). A store that finds no round running and none
started in the last `[geo] consumer_offset_upload_interval` (50 ms by
default) starts one at once, and the stores that arrive meanwhile share the
next one, so a busy log costs one put an interval and not one a store. The
puts take upload slots of their own on the round shard, as many as
`[tiered_storage.jobs] fresh_uploads`, so they never wait for an idle shard,
and a round that stores many logs does not delay the fresh uploads that the
producers on that shard wait for. A put that fails is tried again in a later
round, after a wait that doubles from twice the interval up to a second. A
store whose position is not stored within 10 seconds, or whose partition
stops being led here, is answered with
`TransientNotCommitted` (57): its commit stands, and the SDK sends the same
request again, which the partition answers from its dedup table and which
waits again, on the current primary. `disabled` answers these stores at the
commit, as a poll's `auto_commit` always is. The HTTP API refuses group
offset stores, so they all come over the binary transports.

Every `[geo] positions_poll_interval` (1 second by default), shard 0 of each
node that leads a partition of a geo or shadow topic lists
`<prefix>/meta/positions/` in the store of each peer, reads the objects whose
etag changed, and takes the highest position of each group across the
peer's nodes. The partition's primary commits the positions that win over
its own. It does not move a group that has members in this cluster, whose
consumers' commits decide its position here, except in the wait after a
start described below, when no group reads. A position ahead of what the
partition serves is kept, and the group's polls wait there. A position for a
group name that does not exist here is kept until a group of that name is
created. That group's first polls wait until the position is bound to it.

After a node starts, the polls of groups and plain consumers on geo and shadow
partitions, and the reads of external offsets there, wait, with
`TransientNotAccepted` (58), until the partition took the positions of every
peer once, or until `[geo] positions_resume_timeout` (10 seconds by default)
passed. A datacenter that returns therefore resumes a group from where the
other datacenters left it.

A group moved to another datacenter needs no step to hand over its
positions. Stop its consumers, wait `positions_poll_interval` until the
other datacenter took the last position (plus `positions_publish_interval`
for a group that commits on read), and start them there. A group whose
consumers start sooner keeps the position its datacenter took before them,
and reads again what came after it, skipping nothing.

Each shard exports:

- `geo_peer_position_requests_total` and `geo_peer_position_failures_total`,
  per `origin` and `request` (`list` or `get`), count the requests for the
  peer's positions and the ones that failed.
- `geo_peer_positions_adopted_total`, per `origin`, counts the positions of
  the peer that the partitions here proposed to take.
- `geo_positions_stored_total` and `geo_positions_store_failures_total` count
  the objects of positions that the node stored and the ones its store
  refused.
- `geo_positions_commits_confirmed_total` counts explicit offset stores that receive a successful reply, normally after upload or without an upload if the group disappeared or the shadow detached.
- `geo_positions_commits_uncertain_total` counts held offset stores answered with `TransientNotCommitted` (57) after timing out or losing leadership.
- `geo_positions_commits_refused_total` counts stores refused with `TooManyConsumerOffsets` (3024) for lack of geo position slots, including reservation failures before a reply is held.
- `geo_positions_crowded_wait_timeouts_total` counts times a crowded partition stopped waiting for missing peer views after `positions_resume_timeout` and proceeded with unknown holders.
- `geo_positions_resume_waiting` is 1 while group polls on the shard wait for
  the peers' positions after a start.
