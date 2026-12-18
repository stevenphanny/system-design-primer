// Condensed from donnemartin/system-design-primer (CC BY 4.0). Summaries, quiz questions and quick cards are rewritten from that text.
// quiz: [question, [correct answer, three wrong ones], why]. Options are shuffled on the page.
// flags: k "dated" = overtaken by events since the source was written, "check" = needs a caveat. "find" places the note inside the original text.
const GROUPS = [
  ["start", "Start here"],
  ["trade", "Trade-offs"],
  ["edge", "Getting requests in"],
  ["data", "Servers and data"],
  ["talk", "How services talk"],
  ["num", "Numbers"]
];

const TOPICS = [
{id:"approach",g:"start",c:"green",t:"How to approach a question",
 gist:"The interview is an open-ended conversation, and you are expected to lead it. Four steps keep you on track.",
 pts:[
  ["Step 1: scope it","Gather requirements before designing. Ask who uses it, how, how many users, how much data, how many requests per second, and the read to write ratio."],
  ["Step 2: high level design","Sketch the main components and connections, and justify your ideas."],
  ["Step 3: core components","Go deep on each core piece. For a URL shortener that means hashing, collisions, SQL or NoSQL, schema, and the API."],
  ["Step 4: scale it","Find bottlenecks given your constraints, then address them with load balancers, horizontal scaling, caching or sharding. Discuss the trade-off each time."],
  ["How much to study","You don't need to know everything. Start broad, then go deeper in a few areas. Short timeline means breadth and some questions; long timeline means more depth and most questions."]],
 cons:[],
 flags:[{k:"check",find:"Scalability Lecture at Harvard",t:"Several links in the original are old. Some only work through the Internet Archive and others may be dead."}],
 quiz:[
  ["You've just heard “Design Pastebin”. What do you do first?",["Ask about use cases, constraints and assumptions","Draw a load balancer and web servers","Choose between SQL and NoSQL","Write the database schema"],"Step 1 is scoping the problem. Every later choice depends on those constraints."],
  ["When do load balancers, caching and sharding enter the discussion?",["Step 4, once you have identified bottlenecks","Step 1, as assumptions","Step 2, before drawing components","Only if the interviewer names them"],"Scaling comes last and answers specific bottlenecks."],
  ["With a short timeline, what does the study guide tell you to aim for?",["Breadth, plus some interview questions","Depth in databases only","Every question with a solution","Memorising company architectures"],"Short timeline: breadth. Longer timelines add depth and more questions."]],
 cards:[
  ["Name the four steps for a system design question.","1. Use cases, constraints, assumptions\n2. High level design\n3. Core components\n4. Scale the design"],
  ["Which questions help you scope a system?","Who uses it and how? How many users? Inputs and outputs? How much data? Requests per second? Read to write ratio?"],
  ["Who leads a system design interview?","You do. It's an open-ended conversation and you are expected to lead it."]]},

{id:"scalability",g:"trade",c:"gold",t:"Performance vs scalability",
 gist:"A service is scalable if adding resources raises performance in proportion.",
 pts:[
  ["Performance problem","The system is slow for a single user."],
  ["Scalability problem","The system is fast for a single user but slow under heavy load."],
  ["What more performance means","Usually serving more units of work. It can also mean handling larger units of work, such as when datasets grow."]],
 cons:[],flags:[],
 quiz:[
  ["One user gets a page in 80 ms. At peak, everyone waits 6 seconds. What kind of problem is this?",["Scalability","Performance","Consistency","Durability"],"Fast for one user, slow under heavy load: scalability."],
  ["You double the servers and throughput doubles. What does that show?",["The service is scalable","The service is consistent","Latency has halved","The service is highly available"],"Performance grew in proportion to the resources added."]],
 cards:[
  ["Performance problem or scalability problem: how do you tell?","Performance: slow for a single user.\nScalability: fast for a single user, slow under heavy load."],
  ["What makes a service scalable?","Performance increases in proportion to the resources you add."]]},

{id:"latency",g:"trade",c:"gold",t:"Latency vs throughput",
 gist:"Aim for maximal throughput with acceptable latency.",
 pts:[
  ["Latency","The time to perform some action or produce some result."],
  ["Throughput","The number of such actions or results per unit of time."]],
 cons:[],flags:[],
 quiz:[
  ["“Each request takes 200 ms” describes…",["Latency","Throughput","Availability","Scalability"],"Time per action is latency."],
  ["What is the usual goal?",["Maximal throughput with acceptable latency","Minimal latency at any throughput","Equal latency and throughput","Maximal latency with steady throughput"],"You push throughput up while keeping latency acceptable."]],
 cards:[["Define latency and throughput.","Latency: time to do one action.\nThroughput: number of actions per unit of time."]]},

{id:"cap",g:"trade",c:"gold",t:"Availability vs consistency",
 gist:"Networks fail, so you must tolerate partitions. During one, you choose between consistency and availability.",
 pts:[
  ["Consistency","Every read receives the most recent write or an error."],
  ["Availability","Every request receives a response, with no guarantee that it's the most recent version."],
  ["Partition tolerance","The system keeps operating despite network failures that split it."],
  ["Choose CP","When the business needs atomic reads and writes. Waiting on the partitioned node might end in a timeout error."],
  ["Choose AP","When eventual consistency is fine, or the system must keep working despite external errors. Responses might not be the latest data."]],
 cons:[],
 flags:[{k:"check",find:"you can only support two of the following",t:"“Pick two of three” is a simplification. As the source goes on to say, partitions will happen, so the real choice is what to give up during one. Interviewers may also expect PACELC: with no partition, you still trade latency against consistency."}],
 quiz:[
  ["Why isn't “CA” a realistic choice for a distributed system?",["Networks aren't reliable, so partitions must be tolerated","It costs too much hardware","Databases can't provide consistency","Availability always implies consistency"],"Partition tolerance isn't optional, which leaves C or A."],
  ["A bank transfer needs atomic reads and writes. Which do you lean towards?",["CP","AP","Neither; CAP doesn't apply","Weak consistency"],"CP is the fit when the business requires atomic reads and writes."],
  ["During a partition, an AP system…",["Returns the most readily available version, perhaps stale","Returns an error until the partition heals","Blocks all writes forever","Guarantees the latest write"],"AP answers with whatever version a node has, then propagates writes once the partition is resolved."]],
 cards:[
  ["CAP: what does consistency mean?","Every read receives the most recent write or an error."],
  ["CAP: what does availability mean?","Every request receives a response, without a guarantee that it holds the most recent version."],
  ["When do you choose CP, and what does it cost?","When you need atomic reads and writes. The cost: requests might time out during a partition."],
  ["When do you choose AP, and what does it cost?","When eventual consistency is acceptable or the system must keep working. The cost: responses might be stale."]]},

{id:"consistency",g:"trade",c:"gold",t:"Consistency patterns",
 gist:"With several copies of the same data, decide how soon a read must see a write.",
 pts:[
  ["Weak","After a write, reads may or may not see it. Best effort. Seen in memcached; suits VoIP, video chat and realtime multiplayer games."],
  ["Eventual","Reads will see the write eventually, typically within milliseconds. Replication is asynchronous. Seen in DNS and email; suits highly available systems."],
  ["Strong","After a write, reads will see it. Replication is synchronous. Seen in file systems and RDBMSes; suits systems that need transactions."]],
 cons:[],flags:[],
 quiz:[
  ["On a phone call you lose reception for a few seconds and never hear what was said. Which pattern is that?",["Weak consistency","Eventual consistency","Strong consistency","Partition tolerance"],"Lost data isn't replayed: best effort only."],
  ["Which pattern replicates data synchronously?",["Strong","Eventual","Weak","None of them"],"Synchronous replication is what lets every later read see the write."],
  ["DNS is a typical example of…",["Eventual consistency","Strong consistency","Weak consistency","ACID transactions"],"Changes propagate asynchronously and are seen eventually."]],
 cards:[
  ["Weak consistency: behaviour and a fitting use?","After a write, reads may or may not see it. VoIP, video chat, realtime games."],
  ["Eventual consistency: how is data replicated, and where is it seen?","Asynchronously. DNS and email."],
  ["Strong consistency: how is data replicated, and where is it seen?","Synchronously. File systems and RDBMSes, where you need transactions."]]},

{id:"availability",g:"trade",c:"gold",t:"Availability patterns",
 gist:"Two complementary patterns keep a service up: fail-over and replication.",
 pts:[
  ["Active-passive","Heartbeats run between the active server and a standby. If they stop, the passive server takes over the IP address. A hot standby means less downtime than a cold one."],
  ["Active-active","Both servers manage traffic and share the load. DNS, or your application logic for internal servers, must know about both."],
  ["Counting nines","99.9% allows about 8h 45min of downtime a year. 99.99% allows about 52min."],
  ["In sequence","Availability multiplies, so it falls: 99.9% × 99.9% = 99.8%."],
  ["In parallel","1 − (1 − A) × (1 − B), so it rises: two 99.9% components give 99.9999%."]],
 cons:["Fail-over adds more hardware and complexity.","Data can be lost if the active system fails before new writes reach the passive one."],
 flags:[{k:"dated",find:"can also be referred to as master-slave failover",t:"Current docs mostly say primary/replica (or leader/follower) instead of master/slave. Use the newer terms in an interview and recognise the older ones."}],
 quiz:[
  ["Two 99.9% components sit one after the other in the request path. What's the total?",["99.8%","99.9%","99.9999%","99.95%"],"In sequence you multiply: 0.999 × 0.999 ≈ 0.998."],
  ["In active-passive, what triggers the takeover?",["The heartbeat is interrupted","The passive server gets a user request","DNS TTL expires","CPU load passes a limit"],"The standby watches heartbeats and takes over the active's IP address."],
  ["About how much downtime a year does 99.99% allow?",["52 minutes","8 hours 45 minutes","5 minutes","3.5 days"],"Four nines: 52min 35.7s a year. Three nines: 8h 45min 57s."]],
 cards:[
  ["Active-passive vs active-active?","Active-passive: one handles traffic, a standby takes over when heartbeats stop.\nActive-active: both handle traffic."],
  ["Availability of components in sequence?","A × B. Two at 99.9% give 99.8%."],
  ["Availability of components in parallel?","1 − (1 − A) × (1 − B). Two at 99.9% give 99.9999%."],
  ["Yearly downtime at three nines and four nines?","99.9%: about 8h 45min.\n99.99%: about 52min."],
  ["What data risk comes with fail-over?","Loss of data if the active fails before newly written data is replicated to the passive."]]},

{id:"dns",g:"edge",c:"lime",t:"Domain name system",
 gist:"DNS translates a domain name such as www.example.com to an IP address.",
 pts:[
  ["Hierarchy","A few authoritative servers sit at the top level. Your router or ISP tells you which DNS servers to contact."],
  ["Caching","Lower level servers, your OS and your browser cache results for the time to live (TTL). Cached mappings can go stale."],
  ["Records","NS names the DNS servers for a domain. MX names the mail servers. A points a name to an IP address. CNAME points a name to another name."],
  ["Routing traffic","Managed services can route by weighted round robin, latency or geolocation. Weighted round robin helps with maintenance, uneven cluster sizes and A/B tests."]],
 cons:["A lookup adds a slight delay, though caching softens it.","Managing DNS servers is complex, so it's generally left to governments, ISPs and large companies.","A DDoS attack on a DNS provider can make sites unreachable."],
 flags:[
  {k:"dated",find:"DNS services have recently come under",t:"“Recently” means the October 2016 attack on Dyn. It is still a good example of DNS as a single point of failure."},
  {k:"check",find:"(example.com to www.example.com)",t:"Standard DNS doesn't allow a CNAME on a bare domain such as example.com, because other records must exist there. Providers work around it with ALIAS records or CNAME flattening."}],
 quiz:[
  ["Which record points a name to an IP address?",["A","CNAME","MX","NS"],"A is for address. CNAME points a name to another name."],
  ["You changed an IP address but some users still reach the old server. Why?",["Caches keep the old mapping until its TTL runs out","The MX record is wrong","DNS is strongly consistent","The load balancer is in layer 4 mode"],"Browsers, operating systems and lower level servers all cache DNS results."],
  ["You want to send 5% of users to a new version using DNS. Which routing method fits?",["Weighted round robin","Geolocation","Latency-based","MX priority"],"Weighted round robin covers A/B tests, maintenance and uneven cluster sizes."]],
 cards:[
  ["A record vs CNAME?","A points a name to an IP address.\nCNAME points a name to another name."],
  ["NS record vs MX record?","NS: the DNS servers for your domain.\nMX: the mail servers that accept messages."],
  ["What controls how long a DNS result is cached?","The time to live (TTL)."],
  ["Three ways a managed DNS can route traffic?","Weighted round robin, latency-based, geolocation-based."]]},

{id:"cdn",g:"edge",c:"sky",t:"Content delivery network",
 gist:"A global network of proxy servers that serves content from close to the user.",
 pts:[
  ["Why it helps","Users get content from a nearby data center, and your servers skip every request the CDN fulfils."],
  ["What it serves","Generally static files: HTML, CSS, JS, photos, videos. Some CDNs support dynamic content too."],
  ["Push CDN","You upload content whenever it changes. Minimal traffic, maximal storage. Suits low-traffic sites or content that rarely changes."],
  ["Pull CDN","The CDN fetches from your server on the first request, then caches it for the TTL. Minimal storage, but the first request is slower. Suits heavy traffic."]],
 cons:["Cost can be significant, depending on traffic.","Content can be stale if you update it before its TTL expires.","URLs for static content must change to point to the CDN."],
 flags:[{k:"dated",find:"although some CDNs such as Amazon",t:"Dynamic content is now routine. Major CDNs also run your code at the edge, for example Cloudflare Workers and Lambda@Edge."}],
 quiz:[
  ["A site has heavy traffic and lots of content. Which CDN type fits?",["Pull","Push","Neither","Either, they behave the same"],"Pull keeps only recently requested content and spreads the load."],
  ["What is the cost of a pull CDN's first request?",["It's slower, because the CDN must fetch the file from your server","It always fails","You must upload the file first","It uses the most storage"],"After the first request the content is cached until its TTL expires."],
  ["What does a push CDN trade away?",["Storage, to minimise traffic","Traffic, to minimise storage","Consistency, to gain availability","Security, to gain speed"],"Content is uploaded only when new or changed, but everything sits on the CDN."]],
 cards:[
  ["Push CDN: how it works and when to use it?","You upload content when it changes. Good for low traffic or rarely updated content."],
  ["Pull CDN: how it works and when to use it?","It fetches content on first request and caches it for the TTL. Good for heavy traffic."],
  ["Two ways a CDN improves performance?","Users get content from nearby data centers, and your servers don't handle requests the CDN fulfils."]]},

{id:"lb",g:"edge",c:"pink",t:"Load balancer",
 gist:"Spreads incoming requests across servers, so no single one is overloaded or a single point of failure.",
 pts:[
  ["What it prevents","Requests going to unhealthy servers, overloaded resources, and a single point of failure."],
  ["Extra jobs","SSL termination, so backends skip the encryption work. Session persistence, by sending a client to the same instance with cookies."],
  ["Routing methods","Random, least loaded, session or cookies, round robin, weighted round robin, layer 4, layer 7."],
  ["Layer 4","Looks at the transport layer: IP addresses and ports, not packet contents. Faster, less flexible."],
  ["Layer 7","Looks at the application layer: headers, message, cookies. Can send video traffic to video servers and billing to hardened servers."],
  ["Horizontal scaling","Add commodity machines instead of buying one bigger server. Servers must be stateless, with sessions kept in a database or a persistent cache."]],
 cons:["It can become a bottleneck if under-resourced or misconfigured.","It adds complexity.","A single load balancer is itself a single point of failure, and running several adds more complexity."],
 flags:[
  {k:"dated",find:"SSL termination",t:"People still say “SSL termination”, but the protocol in use is TLS. SSL itself is long deprecated."},
  {k:"dated",find:"ELB listener config",t:"This links to AWS's Classic Load Balancer. The current choices are the Application Load Balancer (layer 7) and the Network Load Balancer (layer 4)."}],
 quiz:[
  ["You need /video and /billing sent to different servers. Which load balancing do you need?",["Layer 7","Layer 4","DNS round robin","Active-passive"],"Only layer 7 reads the request contents."],
  ["Why must servers be stateless to scale horizontally?",["Any server may handle the next request, so sessions can't live on one machine","Stateless servers use less disk","Load balancers can't read cookies","It removes the need for a database"],"Keep sessions in a central database or persistent cache."],
  ["You add one load balancer to remove a single point of failure. What's the catch?",["The load balancer is now a single point of failure","Servers can no longer be cloned","Sessions stop working","Layer 4 becomes impossible"],"That's why they run in active-passive or active-active pairs."]],
 cards:[
  ["Layer 4 vs layer 7 load balancing?","Layer 4: routes on IP and port. Less time and computing.\nLayer 7: reads headers, message and cookies. More flexible."],
  ["What is SSL termination, and why do it at the load balancer?","It decrypts requests and encrypts responses there, so backends skip costly work and don't each need a certificate."],
  ["Horizontal vs vertical scaling?","Horizontal: more commodity machines; cheaper and more available.\nVertical: one bigger, more expensive server."],
  ["Where do sessions go when servers are stateless?","A centralized store: a database or a persistent cache such as Redis."],
  ["How do you stop the load balancer being a single point of failure?","Run several, in active-passive or active-active mode."]]},

{id:"proxy",g:"edge",c:"gold",t:"Reverse proxy (web server)",
 gist:"A web server that sits in front of your internal services and gives the public one interface.",
 pts:[
  ["Security","Hides backend servers, blocks IPs, limits connections per client."],
  ["Flexibility","Clients see only the proxy's IP, so you can scale or reconfigure the servers behind it."],
  ["Work it takes on","SSL termination, compression, caching, and serving static content directly."],
  ["Against a load balancer","A load balancer is useful when you have several servers, often serving the same function. A reverse proxy is useful even with one. NGINX and HAProxy can do both."]],
 cons:["It adds complexity.","A single reverse proxy is a single point of failure, and adding a fail-over pair adds more complexity."],
 flags:[],
 quiz:[
  ["You have exactly one application server. Which is still useful?",["A reverse proxy","A load balancer","Sharding","Active-active failover"],"You still gain caching, compression, SSL termination and security."],
  ["Which is NOT a listed benefit of a reverse proxy?",["Guaranteeing strong consistency","Hiding backend servers","Compressing responses","Serving static content"],"Consistency is a data concern, not a proxy feature."]],
 cards:[
  ["Load balancer vs reverse proxy?","Load balancer: for several servers, often with the same function.\nReverse proxy: useful even with one server."],
  ["Name four jobs a reverse proxy can do.","Any four: hide backends, SSL termination, compression, caching, static content, limit connections."]]},

{id:"app",g:"data",c:"apricot",t:"Application layer",
 gist:"Split the web layer from the application layer so you can scale and configure each on its own.",
 pts:[
  ["Why split","Adding an API means adding application servers, without necessarily adding web servers."],
  ["Single responsibility","Small, autonomous services that work together let small teams plan for rapid growth."],
  ["Microservices","Independently deployable, small, modular services. Each runs its own process and talks through a lightweight, well-defined mechanism."],
  ["Service discovery","Consul, Etcd and Zookeeper track registered names, addresses and ports. Health checks verify each service, often over HTTP."]],
 cons:["Loosely coupled services need a different approach to architecture, operations and process than a monolith.","Microservices add complexity in deployments and operations."],
 flags:[{k:"dated",find:"can help services find each other",t:"Many teams now get service discovery from Kubernetes, which has DNS-based discovery and health probes built in and stores its state in etcd. The source doesn't mention it."}],
 quiz:[
  ["What does service discovery keep track of?",["Names, addresses and ports of services","User sessions","Database schemas","CDN cache expiry"],"Services register so others can find them, and health checks verify them."],
  ["What is a real cost of microservices?",["More complex deployments and operations","They can't be scaled independently","They require a single shared process","They rule out queues"],"Independence is the benefit; operational complexity is the bill."]],
 cards:[
  ["Why separate the web layer from the application layer?","So you can scale and configure each independently."],
  ["What is a microservice?","A small, modular, independently deployable service with its own process and a well-defined, lightweight interface."],
  ["What does service discovery do? Name a tool.","Tracks names, addresses and ports so services can find each other. Consul, Etcd or Zookeeper."]]},

{id:"sql",g:"data",c:"yellow",t:"Relational databases and replication",
 gist:"Data in tables, protected by ACID transactions. Replication copies it, to serve more reads and survive failures.",
 pts:[
  ["ACID","Atomicity: all or nothing. Consistency: one valid state to another. Isolation: concurrent results match serial ones. Durability: committed stays committed."],
  ["Master-slave","The master takes reads and writes and copies writes to slaves, which serve only reads. If the master dies, you're read-only until one is promoted."],
  ["Master-master","Both take reads and writes and coordinate. If either goes down, both reads and writes continue."]],
 cons:["Writes can be lost if the master fails before they replicate.","Heavy writes bog down replicas, and more replicas mean more lag.","Promoting a slave needs extra logic.","Master-master needs a load balancer or app logic to pick where to write, and conflict resolution.","Most master-master setups are loosely consistent or slower to write."],
 flags:[
  {k:"dated",find:"The master serves reads and writes, replicating",t:"Say primary and replica today. MySQL 8 itself renamed its replication commands and settings."},
  {k:"dated",find:"whereas read replicas only support writing sequentially",t:"No longer the default in MySQL: from 8.0.27, replicas apply changes with several parallel workers."}],
 quiz:[
  ["The master fails in a master-slave setup. What can the system still do before a promotion?",["Serve reads only","Serve reads and writes","Serve writes only","Nothing at all"],"Slaves hold copies and serve only reads."],
  ["Which ACID property says a transaction is all or nothing?",["Atomicity","Consistency","Isolation","Durability"],"Atomic means it can't be split."],
  ["You keep adding read replicas to a write-heavy system. What gets worse?",["Replication lag","Index size","DNS propagation","Schema strictness"],"Every write is replayed on every replica, leaving less room for reads."]],
 cards:[
  ["What does ACID stand for?","Atomicity, Consistency, Isolation, Durability."],
  ["Master-slave replication: who reads, who writes?","The master does both. Slaves serve only reads."],
  ["Two drawbacks of master-master replication?","It needs something to decide where to write, and conflict resolution. Most setups are also loosely consistent or slower to write."],
  ["Why doesn't replication help much with heavy writes?","Every write is replayed on every replica, which bogs them down and increases lag."]]},

{id:"sqlscale",g:"data",c:"yellow",t:"Federation, sharding, denormalization",
 gist:"Three ways past one database: split by function, split by rows, or copy data to avoid joins.",
 pts:[
  ["Federation","Split by function, such as forums, users and products. Each database gets less traffic, less lag and better cache hits, and you can write in parallel."],
  ["Sharding","Each database holds a subset of the data, often by last name initial or location. Less traffic, smaller indexes, parallel writes. One shard down leaves the rest working."],
  ["Denormalization","Write redundant copies to avoid expensive joins. Trades some write performance for read performance. Reads can outnumber writes 100:1 or even 1000:1."],
  ["Materialized views","PostgreSQL and Oracle can store redundant data and keep the copies consistent for you."],
  ["Consistent hashing","A sharding function based on it reduces the data moved when you rebalance."]],
 cons:["Federation doesn't help when the schema needs huge functions or tables.","Federation and sharding both need application changes, make joins harder, and add hardware.","Shards can become lopsided, for example when power users land on one.","Denormalized data is duplicated, must be kept in sync, and can be slower under heavy writes."],
 flags:[{k:"check",find:"Common ways to shard a table of users",t:"Last name initial is easy to explain but spreads users unevenly. Hashing a user ID is a common alternative. Mention the hot-shard problem whichever you pick."}],
 quiz:[
  ["You split one database into users, products and forums. What is that?",["Federation","Sharding","Denormalization","Replication"],"Federation splits by function. Sharding splits rows of the same data."],
  ["Reads outnumber writes 1000:1 and joins are slow. Which helps most directly?",["Denormalization","Master-master replication","Disabling indexes","Back pressure"],"Redundant copies avoid the join at read time."],
  ["Why use consistent hashing for shards?",["Rebalancing moves less data","It makes joins free","It removes the need for replicas","It sorts keys alphabetically"],"It reduces the amount of data transferred when you rebalance."]],
 cards:[
  ["Federation vs sharding?","Federation splits databases by function.\nSharding splits the same data into subsets."],
  ["What is a lopsided shard?","One shard with much more load than the others, for example because of a set of power users."],
  ["What does denormalization trade?","Some write performance, for better read performance, by storing redundant copies."],
  ["What happens to the rest when one shard fails?","The others stay operational, but you still want replication to avoid data loss."]]},

{id:"tuning",g:"data",c:"yellow",t:"SQL tuning",
 gist:"Benchmark and profile first. Then fix the schema, indices, joins and hot tables.",
 pts:[
  ["Measure","Benchmark by simulating high load with a tool such as ab. Profile with a tool such as the slow query log."],
  ["Tighten the schema","CHAR for fixed-length fields, TEXT for large text, DECIMAL for currency, NOT NULL where it applies. Store the location of a large blob, not the blob."],
  ["Use good indices","Index columns you SELECT, GROUP BY, ORDER BY or JOIN. They're usually self-balancing B-trees, with logarithmic search, insert and delete."],
  ["Avoid expensive joins","Denormalize where performance demands it."],
  ["Partition tables","Put hot spots in a separate table to help keep it in memory."]],
 cons:["An index takes more space.","Writes can get slower, because the index must be updated too.","For big data loads, it might be faster to disable indices, load, then rebuild."],
 flags:[
  {k:"dated",find:"In some cases, the query cache",t:"MySQL deprecated the query cache in 5.7.20 and removed it in 8.0. Don't suggest tuning it. Cache in the application or with Redis instead."},
  {k:"check",find:"for larger numbers up to 2^32",t:"That range needs an unsigned INT. A signed 32-bit INT stops at about 2.1 billion, so use BIGINT for IDs that could grow."}],
 quiz:[
  ["What should you do before optimizing queries?",["Benchmark and profile","Add an index on every column","Shard the database","Switch to NoSQL"],"Measure to uncover the real bottleneck."],
  ["What is the cost of adding an index?",["More space and slower writes","Slower reads","Loss of ACID","Data can't be sorted"],"Each write must also update the index."],
  ["Which type suits currency?",["DECIMAL","FLOAT","VARCHAR(255)","BLOB"],"DECIMAL avoids floating point representation errors."]],
 cards:[
  ["What structure do indices usually use, and how fast is it?","A self-balancing B-tree. Searches, inserts and deletes take logarithmic time."],
  ["What do indices cost you?","Extra space, and slower writes because the index must be updated."],
  ["Why DECIMAL for money?","It avoids floating point representation errors."],
  ["How should you handle a large blob?","Don't store it in the table. Store the location of where to get it."]]},

{id:"nosql",g:"data",c:"yellow",t:"NoSQL stores",
 gist:"Four families: key-value, document, wide column and graph. Data is denormalized and joins generally happen in the application.",
 pts:[
  ["BASE","Basically available, soft state, eventual consistency. It chooses availability over consistency."],
  ["Key-value","A hash table: O(1) reads and writes, often from memory or SSD. Good for simple models or rapidly changing data, such as a cache layer."],
  ["Document","A key-value store whose values are documents (JSON, XML) you can query by their structure. Flexible; good for occasionally changing data."],
  ["Wide column","A nested map of column families, row keys and timestamped columns. Bigtable, HBase, Cassandra. Highly available and scalable; for very large data sets."],
  ["Graph","Nodes are records and arcs are relationships. Strong for many-to-many data, such as a social network."]],
 cons:["Most lack true ACID transactions.","Key-value stores offer few operations, so complexity moves into your application."],
 flags:[
  {k:"dated",find:"Most NoSQL stores lack true ACID transactions",t:"Weaker than it was. MongoDB and DynamoDB both added multi-item ACID transactions in 2018, and some stores let you choose the consistency level per request."},
  {k:"dated",find:"They are relatively new and are not yet widely-used",t:"Graph databases are more established now. Neo4j has its own query language, Cypher, and GQL became an ISO standard in April 2024."}],
 quiz:[
  ["You need a simple, very fast session lookup by ID. Which family?",["Key-value","Graph","Wide column","Relational with joins"],"Simple model, O(1) reads and writes."],
  ["Which store fits a huge data set with row keys and column families?",["Wide column","Document","Key-value","Graph"],"That is the Bigtable, HBase and Cassandra model."],
  ["What does the E in BASE stand for?",["Eventual consistency","Encrypted storage","Exact ordering","Elastic scaling"],"Basically available, soft state, eventual consistency."]],
 cards:[
  ["Name the four NoSQL families.","Key-value, document, wide column, graph."],
  ["What does BASE stand for?","Basically Available, Soft state, Eventual consistency."],
  ["Key-value store: abstraction and best use?","A hash table. Simple data models or rapidly changing data, such as an in-memory cache layer."],
  ["Name three wide column stores.","Bigtable, HBase, Cassandra."],
  ["When does a graph database fit?","Complex relationships with many foreign keys or many-to-many links, such as a social network."]]},

{id:"choose",g:"data",c:"yellow",t:"SQL or NoSQL",
 gist:"Match the store to the shape of the data, the joins you need and the throughput.",
 pts:[
  ["Lean SQL","Structured, relational data with a strict schema, complex joins or transactions. Clear scaling patterns, mature tools, and very fast lookups by index."],
  ["Lean NoSQL","Semi-structured or non-relational data, a flexible schema, no complex joins, many TB or PB, very high throughput."],
  ["Good NoSQL data","Clickstream and logs, leaderboards, shopping carts and other temporary data, hot tables, metadata and lookup tables."]],
 cons:[],
 flags:[{k:"dated",find:"Reasons for NoSQL",t:"The line has blurred. PostgreSQL stores and indexes JSON, and distributed SQL databases such as Spanner and CockroachDB scale writes across machines. Argue from the workload, not the label."}],
 quiz:[
  ["An order system needs transactions and complex joins. Start with…",["SQL","A key-value store","A wide column store","A CDN"],"Transactions and joins are listed reasons for SQL."],
  ["Which data is well suited to NoSQL?",["Rapidly ingested clickstream logs","Double-entry bookkeeping","Highly relational HR records","Data with a strict schema"],"Clickstream and log ingest is a listed NoSQL fit."]],
 cards:[
  ["Four reasons to pick SQL?","Any four: structured data, strict schema, relational data, complex joins, transactions, clear scaling patterns, established tools, fast index lookups."],
  ["Four reasons to pick NoSQL?","Any four: semi-structured data, flexible schema, non-relational data, no complex joins, many TB or PB, very data intensive, very high throughput."],
  ["Three kinds of data well suited to NoSQL?","Any three: clickstream and logs, leaderboards, shopping carts, hot tables, metadata and lookup tables."]]},

{id:"cache",g:"data",c:"orange",t:"Caching",
 gist:"Keep hot data in fast memory to cut load times and take pressure off servers and databases.",
 pts:[
  ["Where caches live","Client (OS or browser), CDN, web server or reverse proxy, database, and application caches such as Memcached and Redis."],
  ["Why it helps databases","Popular items skew load across partitions. A cache in front absorbs uneven load and spikes."],
  ["Limited RAM","Algorithms such as least recently used (LRU) drop cold entries and keep hot data."],
  ["Cache queries","Hash the query as the key. Simple, but one changed cell means deleting every cached query that might include it."],
  ["Cache objects","Store assembled objects and remove them when their data changes. Good candidates: user sessions, rendered pages, activity streams, user graph data."],
  ["Redis extras","A persistence option, and built-in structures such as sorted sets and lists."]],
 cons:["You must keep the cache consistent with the source of truth.","Cache invalidation is a difficult problem.","It needs application changes.","File-based caching makes cloning and auto-scaling harder."],
 flags:[{k:"dated",find:"Redis has the following additional features",t:"The choice has widened. After Redis changed its licence in 2024, an open-source fork called Valkey appeared. The concepts are the same."}],
 quiz:[
  ["What is the main problem with caching at the query level?",["It's hard to know which cached queries to delete when data changes","Queries can't be hashed","It only works with Redis","It needs a CDN"],"One changed cell can affect many cached queries."],
  ["RAM is full. What does LRU evict?",["The entry not used for the longest time","The largest entry","The newest entry","A random entry"],"Least recently used entries are the cold ones."],
  ["Why avoid file-based caching?",["It makes cloning and auto-scaling harder","It's always slower than the database","It can't store HTML","It breaks DNS"],"A server with its own local files is harder to clone."]],
 cards:[
  ["Name five places to cache.","Client, CDN, web server, database, application."],
  ["Query-level vs object-level caching?","Query: hash the query as a key; hard to invalidate.\nObject: cache assembled objects; remove when the data changes."],
  ["What does LRU do?","Evicts the least recently used entries, keeping hot data in RAM."],
  ["What can Redis do beyond plain key-value caching?","Persist data, and use built-in structures such as sorted sets and lists."],
  ["Name three good things to cache.","Any three: user sessions, rendered web pages, activity streams, user graph data."]]},

{id:"cacheup",g:"data",c:"orange",t:"When to update the cache",
 gist:"Four strategies, which differ in who writes to the database and when.",
 pts:[
  ["Cache-aside","The app checks the cache, loads a miss from the database, then stores it. Also called lazy loading: only requested data is cached. Memcached is generally used this way."],
  ["Write-through","The app writes to the cache, which synchronously writes to the database. Slow writes, fast reads of fresh data, not stale."],
  ["Write-behind","The app writes to the cache, which writes to the database asynchronously. Faster writes."],
  ["Refresh-ahead","The cache refreshes recently accessed entries before they expire. Lower latency if it predicts well."]],
 cons:["Cache-aside: each miss costs three trips, and data can go stale without a TTL or write-through.","Write-through: a new node starts empty, and most written data might never be read.","Write-behind: data can be lost if the cache dies first, and it's more complex to build.","Refresh-ahead: bad predictions perform worse than not using it."],
 flags:[],
 quiz:[
  ["Which strategy risks losing data if the cache goes down?",["Write-behind","Write-through","Cache-aside","Refresh-ahead"],"The database write may not have happened yet."],
  ["In cache-aside, who loads a miss from the database?",["The application","The cache","The CDN","A background worker"],"The cache never talks to storage directly."],
  ["Reads of just-written data must be fast and never stale, and slower writes are fine. Choose…",["Write-through","Cache-aside","Write-behind","Refresh-ahead"],"The cache and database are updated together."]],
 cards:[
  ["Cache-aside: the steps on a miss?","1. Look in the cache and miss\n2. Load from the database\n3. Add to the cache\n4. Return it"],
  ["Write-through: how it works, and its main cost?","The app writes to the cache, which synchronously writes to the database. Writes are slow."],
  ["Write-behind: main benefit and main risk?","Faster writes. Data can be lost if the cache goes down before it reaches the database."],
  ["Refresh-ahead: when does it help?","When the cache can accurately predict which items will be needed."],
  ["How do you limit stale data in cache-aside?","Set a TTL, or use write-through."]]},

{id:"async",g:"data",c:"mint",t:"Asynchronism",
 gist:"Move slow work out of the request. Queue it, answer the user, and let a worker finish.",
 pts:[
  ["Message queue","The app publishes a job and tells the user its status. A worker picks it up, processes it, then signals completion."],
  ["Queue options","Redis is simple but can lose messages. RabbitMQ is popular, but you adapt to AMQP and manage nodes. Amazon SQS is hosted, but can have high latency and deliver twice."],
  ["Task queue","Runs tasks with their data and delivers results. Can support scheduling and heavy background jobs. Example: Celery."],
  ["Back pressure","Limit the queue size so it doesn't outgrow memory. When full, clients get a busy signal or HTTP 503 and retry, perhaps with exponential backoff."],
  ["Work in advance","Do time-consuming work ahead of time, such as periodic aggregation of data."]],
 cons:["For inexpensive calculations and realtime workflows, a queue can just add delay and complexity."],
 flags:[
  {k:"dated",find:"is useful as a simple message broker but messages can be lost",t:"True of basic Redis pub/sub. Redis Streams, added in 5.0 (2018), keeps a log with consumer groups and acknowledgements."},
  {k:"dated",find:"has the possibility of messages being delivered twice",t:"That describes SQS standard queues. FIFO queues offer ordering and exactly-once processing, at lower throughput. Kafka isn't covered here either, and it's a common answer for event streams."}],
 quiz:[
  ["A queue is growing faster than workers drain it. What protects response times?",["Back pressure: limit the queue and return 503 when full","Remove the workers","Make the queue unlimited","Switch the queue to UDP"],"A bounded queue keeps throughput high for jobs already in it."],
  ["Which job should stay synchronous?",["An inexpensive calculation the user is waiting for","Resizing 100 images","Emailing 10,000 followers","A nightly aggregation"],"A queue would add delay and complexity for no gain."],
  ["A client gets a 503 from a full queue. What's a good next step?",["Retry later with exponential backoff","Retry immediately in a tight loop","Drop the request silently","Open more connections"],"Backing off gives the queue time to drain."]],
 cards:[
  ["Describe the message queue workflow.","App publishes a job and tells the user its status. A worker picks it up, processes it, and signals that it's done."],
  ["What is back pressure?","Limiting queue size. When it's full, clients get a busy signal or HTTP 503 and try again later."],
  ["When is asynchronism the wrong choice?","For inexpensive calculations and realtime workflows."],
  ["Message queue vs task queue?","Message queue: receives, holds and delivers messages.\nTask queue: runs tasks with their data and delivers the results."]]},

{id:"http",g:"talk",c:"violet",t:"HTTP, TCP and UDP",
 gist:"HTTP is request and response on top of a transport. TCP guarantees delivery and order; UDP trades that for speed.",
 pts:[
  ["HTTP","A verb plus a resource. GET reads, POST creates or triggers, PUT creates or replaces, PATCH partly updates, DELETE deletes."],
  ["Idempotent","Can be called many times without different outcomes. GET, PUT and DELETE are. POST and PATCH aren't."],
  ["TCP","Connection-oriented, set up with a handshake. Sequence numbers, checksums and acknowledgements get packets there intact and in order. Has flow and congestion control."],
  ["UDP","Connectionless. Datagrams might arrive out of order or not at all. Generally more efficient, and it can broadcast."],
  ["Use TCP when","All data must arrive intact: web servers, databases, SMTP, FTP, SSH."],
  ["Use UDP when","You need the lowest latency and late data is worse than lost data: VoIP, video chat, realtime games."]],
 cons:["TCP's guarantees cause delays.","Many open TCP connections use a lot of memory. Connection pooling helps."],
 flags:[{k:"dated",find:"HTTP is an application layer protocol relying on",t:"The source doesn't cover newer versions. HTTP/2 sends many requests over one TCP connection. HTTP/3, standardised in 2022, runs over QUIC, which is built on UDP and adds its own reliability and encryption."}],
 quiz:[
  ["Which verb is NOT idempotent?",["POST","GET","PUT","DELETE"],"Repeating a POST can create a second resource."],
  ["In a realtime game, late data is worse than lost data. Choose…",["UDP","TCP","SMTP","FTP"],"UDP skips retransmission and ordering."],
  ["Web servers hold thousands of TCP connections to memcached and memory is high. What helps?",["Connection pooling","A longer DNS TTL","Denormalization","More handshakes"],"Pooling reuses connections. Switching to UDP where applicable can help too."]],
 cards:[
  ["Which common HTTP verbs are idempotent?","GET, PUT and DELETE. Not POST or PATCH."],
  ["PUT vs PATCH?","PUT creates or replaces a resource.\nPATCH partially updates it."],
  ["How does TCP guarantee delivery?","Sequence numbers, checksums, acknowledgements and automatic retransmission."],
  ["When do you choose UDP over TCP?","You need the lowest latency, late data is worse than lost data, or you'll do your own error correction."],
  ["Why can many TCP connections be a problem, and what helps?","They use a lot of memory. Connection pooling helps."]]},

{id:"rpc",g:"talk",c:"violet",t:"RPC and REST",
 gist:"RPC exposes behaviours and is often used internally. REST exposes data and is often used for public APIs.",
 pts:[
  ["RPC","A client runs a procedure on a remote server, written as if it were local. Stubs pack and unpack the arguments. Remote calls are usually slower and less reliable than local ones."],
  ["REST","The client acts on resources the server manages. Communication is stateless and cacheable, which makes it great for horizontal scaling."],
  ["Four REST qualities","Identify resources by URI, change them with verbs, use status codes for errors, and link between resources (HATEOAS)."],
  ["Same job, two styles","RPC: POST /resign with a person ID. REST: DELETE /persons/1234."]],
 cons:["RPC: clients become tightly coupled to the service, every new operation needs a new API, and it can be hard to debug.","REST: a poor fit when data isn't a simple hierarchy or an action doesn't map to a verb.","REST: nested resources need several round trips, which hurts on mobile.","REST: responses gain fields over time, so older clients download data they don't need."],
 flags:[
  {k:"dated",find:"Popular RPC frameworks include",t:"A common answer now is gRPC, which uses Protobuf over HTTP/2. Protobuf on its own is a data format, not a full RPC framework."},
  {k:"dated",find:"Fetching complicated resources with nested hierarchies",t:"GraphQL was built for this problem and the next one: clients ask for exactly the fields they need in one request."}],
 quiz:[
  ["You're building a public API over a set of resources. Which is the more usual choice?",["REST","RPC","UDP broadcast","A shared database"],"REST minimises coupling and is often used for public HTTP APIs."],
  ["Which call is in REST style?",["DELETE /persons/1234","POST /resign","GET /readPerson?personid=1234","POST /removeItem"],"The verb carries the action and the URI names the resource."],
  ["Why is REST good for horizontal scaling?",["It's stateless, so any server can answer","It keeps a session on each server","It always uses UDP","It removes the database"],"No server holds client state between requests."]],
 cards:[
  ["RPC vs REST in one line each?","RPC exposes behaviours; often internal, for performance.\nREST exposes data; often public."],
  ["Two drawbacks of RPC?","Any two: tight coupling, a new API per operation, hard to debug, harder to cache with existing tools."],
  ["Two drawbacks of REST?","Any two: poor fit for non-hierarchical data, few verbs, many round trips, growing payloads."],
  ["What does an RPC client stub do?","Packs (marshals) the procedure ID and arguments into a request message."],
  ["What does HATEOAS mean?","Hypertext As The Engine Of Application State: responses include links that tell the client what it can do next."]]},

{id:"security",g:"talk",c:"violet",t:"Security",
 gist:"Unless the role needs security knowledge, you probably only need the basics.",
 pts:[
  ["Encrypt","In transit and at rest."],
  ["Sanitize input","Clean all user input, and any parameter exposed to users, to prevent XSS and SQL injection."],
  ["Parameterized queries","Use them to prevent SQL injection."],
  ["Least privilege","Give each user or service only the access it needs."]],
 cons:[],
 flags:[{k:"dated",find:"This section could use some updates",t:"The original says so itself. The current OWASP Top 10 (2025) puts broken access control first, which isn't covered here. Be ready to mention authentication, authorization, secrets and rate limiting."}],
 quiz:[
  ["What is the most direct defence against SQL injection?",["Parameterized queries","Encryption at rest","A CDN","Compression"],"They keep user input from being run as SQL."],
  ["A service only reads from one table, so it gets read access to that table alone. Which principle is this?",["Least privilege","Single responsibility","Eventual consistency","Back pressure"],"Grant only the access that's needed."]],
 cards:[
  ["The four security basics for a system design interview?","Encrypt in transit and at rest. Sanitize input. Use parameterized queries. Apply least privilege."],
  ["How do you prevent SQL injection?","Parameterized queries, plus sanitizing user input."]]},

{id:"numbers",g:"num",c:"mint",t:"Back-of-the-envelope numbers",
 gist:"Learn a few anchor numbers and you can size a system by hand.",
 pts:[
  ["Seconds in a month","About 2.5 million. So 1 request per second is 2.5 million a month, and 400 per second is 1 billion a month."],
  ["Powers of two","2^10 is a thousand (1 KB), 2^20 a million (1 MB), 2^30 a billion (1 GB), 2^40 a trillion (1 TB)."],
  ["Read 1 MB","From memory 250 µs, from SSD 1 ms, from HDD 30 ms. SSD is 4x memory and HDD is 120x."],
  ["Round trips","Within a data center 0.5 ms. California to the Netherlands and back 150 ms."]],
 cons:[],
 flags:[
  {k:"dated",find:"Handy metrics based on numbers above",t:"These figures are over a decade old. Modern NVMe drives read several GB/s and data center networks run well beyond 1 Gbps, so those rows are now pessimistic. What lasts is the order of magnitude: memory is far faster than disk, and crossing the world is slowest."},
  {k:"check",find:"Powers of two table",t:"The practice solutions say reading from disk takes 80x longer than memory. The latency table gives 120x (30 ms against 250 µs)."}],
 quiz:[
  ["A service gets 1 billion requests a month. About how many per second?",["400","40","4,000","40,000"],"1 billion ÷ 2.5 million seconds = 400."],
  ["Which is slowest?",["A round trip from California to the Netherlands","An HDD seek","Reading 1 MB from memory","A round trip within a data center"],"150 ms, against 10 ms, 0.25 ms and 0.5 ms."],
  ["1 KB per write and 1 billion writes a month. How much new data a month?",["1 TB","1 GB","100 GB","10 TB"],"10^3 bytes × 10^9 = 10^12 bytes, or 1 TB."]],
 cards:[
  ["About how many seconds are in a month?","2.5 million."],
  ["1 billion requests a month is how many per second?","About 400."],
  ["100 million requests a month is how many per second?","About 40."],
  ["2^10, 2^20, 2^30, 2^40 in bytes?","1 KB, 1 MB, 1 GB, 1 TB."],
  ["Time to read 1 MB from memory, SSD and HDD?","250 µs, 1 ms, 30 ms."],
  ["Round trip within a data center, and from California to the Netherlands?","0.5 ms and 150 ms."],
  ["Main memory reference vs L1 cache reference?","100 ns vs 0.5 ns: 200x."]]}
];
