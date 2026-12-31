"""
Comprehensive Skill Catalog & Synonym Map for ATS Matching.
300+ skills with aliases, abbreviations, and importance weights.
Weight tiers: 3=critical/hard skill, 2=important, 1=nice-to-have/soft skill
"""

# Canonical skill name -> list of aliases/synonyms (all lowercase)
SKILL_ALIASES = {
    # Languages
    "python": ["py", "python3", "python2"],
    "javascript": ["js", "ecmascript", "es6", "es2015", "es2020"],
    "typescript": ["ts"],
    "java": ["java 8", "java 11", "java 17", "java ee", "jvm"],
    "c++": ["cpp", "c plus plus"],
    "c#": ["csharp", "c sharp", "dotnet c#"],
    "golang": ["go", "go lang", "go programming"],
    "rust": ["rust lang"],
    "kotlin": ["kotlin/jvm"],
    "swift": ["swiftui"],
    "php": ["php7", "php8"],
    "ruby": ["ruby on rails", "ror"],
    "scala": ["akka"],
    "r": ["r programming", "r language"],
    "matlab": [],
    "perl": [],
    "elixir": ["erlang"],
    "haskell": [],
    "dart": ["flutter dart"],

    # Frontend
    "react": ["react.js", "reactjs", "react native", "react js"],
    "next.js": ["nextjs", "next js"],
    "vue": ["vue.js", "vuejs", "nuxt.js", "nuxtjs"],
    "angular": ["angularjs", "angular 2+", "angular 12", "angular 14", "angular 16"],
    "svelte": ["sveltekit"],
    "html": ["html5", "html/css"],
    "css": ["css3", "scss", "sass", "less"],
    "tailwind": ["tailwind css", "tailwindcss"],
    "bootstrap": [],
    "redux": ["redux toolkit", "zustand", "mobx", "recoil"],
    "webpack": ["vite", "parcel", "rollup", "esbuild"],
    "graphql": ["apollo graphql", "relay"],
    "websocket": ["socket.io", "websockets"],

    # Backend / Frameworks
    "node.js": ["nodejs", "node js", "express.js", "expressjs"],
    "fastapi": ["fast api"],
    "flask": [],
    "django": ["django rest framework", "drf"],
    "spring boot": ["spring", "spring framework", "spring mvc", "spring cloud"],
    "asp.net": [".net", "dotnet", "asp.net core", ".net core", ".net 6", ".net 8"],
    "laravel": [],
    "rails": ["ruby on rails", "ror"],
    "nestjs": ["nest.js"],
    "gin": ["gin-gonic"],
    "grpc": ["protobuf", "protocol buffers"],
    "rest api": ["restful api", "rest apis", "rest", "restful", "http api"],
    "microservices": ["micro-services", "service mesh"],
    "graphql": ["gql"],

    # Databases
    "postgresql": ["postgres", "pg", "psql"],
    "mysql": ["mariadb"],
    "mongodb": ["mongo", "nosql mongo"],
    "redis": ["redis cache", "elasticache"],
    "elasticsearch": ["elastic search", "opensearch", "elk"],
    "cassandra": ["apache cassandra"],
    "dynamodb": ["dynamo db", "aws dynamodb"],
    "sqlite": [],
    "oracle": ["oracle db", "plsql"],
    "sql server": ["mssql", "microsoft sql server", "t-sql"],
    "neo4j": ["graph database"],
    "clickhouse": [],
    "snowflake": [],
    "bigquery": ["big query", "google bigquery"],

    # Cloud & DevOps
    "aws": ["amazon web services", "amazon aws", "ec2", "s3", "lambda", "ecs", "eks", "rds", "sqs", "sns"],
    "azure": ["microsoft azure", "azure devops", "azure functions", "aks"],
    "gcp": ["google cloud", "google cloud platform", "gke", "cloud run", "pub/sub"],
    "docker": ["containerization", "containers"],
    "kubernetes": ["k8s", "k8", "helm", "kubectl"],
    "terraform": ["infrastructure as code", "iac", "pulumi"],
    "ansible": [],
    "jenkins": ["ci/cd pipeline", "jenkins pipeline"],
    "github actions": ["gha"],
    "gitlab ci": ["gitlab ci/cd"],
    "circleci": [],
    "argocd": ["argo cd", "gitops"],
    "prometheus": ["grafana", "monitoring"],
    "nginx": ["load balancer", "reverse proxy"],
    "linux": ["unix", "bash", "shell scripting", "bash scripting"],
    "ci/cd": ["continuous integration", "continuous deployment", "continuous delivery"],
    "devops": ["site reliability", "sre"],

    # Message Queues
    "kafka": ["apache kafka", "confluent kafka", "event streaming"],
    "rabbitmq": ["message queue", "amqp"],
    "sqs": ["aws sqs", "simple queue service"],
    "celery": ["async tasks", "task queue"],
    "airflow": ["apache airflow", "workflow orchestration"],

    # ML / AI
    "machine learning": ["ml", "statistical learning"],
    "deep learning": ["dl", "neural networks"],
    "tensorflow": ["tf", "tensorflow 2"],
    "pytorch": ["torch"],
    "scikit-learn": ["sklearn", "scikit learn"],
    "pandas": ["dataframes"],
    "numpy": ["np"],
    "nlp": ["natural language processing", "text processing", "transformers"],
    "llm": ["large language model", "gpt", "openai api", "langchain", "llamaindex"],
    "computer vision": ["cv", "opencv", "image processing"],
    "data science": ["data analysis", "analytics"],
    "mlops": ["model deployment", "model serving"],
    "spark": ["apache spark", "pyspark", "databricks"],
    "hadoop": ["hdfs", "hive", "mapreduce"],

    # Testing
    "jest": ["javascript testing"],
    "pytest": ["python testing", "unittest"],
    "selenium": ["webdriver", "browser automation"],
    "cypress": ["e2e testing"],
    "playwright": [],
    "junit": ["java testing"],
    "unit testing": ["unit tests", "tdd", "test driven development"],

    # Architecture / Patterns
    "system design": ["distributed systems design", "large scale systems"],
    "microservices": ["soa", "service-oriented architecture"],
    "api design": ["api development", "api gateway"],
    "design patterns": ["solid principles", "oop", "object oriented"],
    "event-driven": ["event driven architecture", "eda", "cqrs", "event sourcing"],
    "distributed systems": ["distributed computing", "high availability", "fault tolerance"],

    # Security
    "oauth": ["oauth2", "openid connect", "oidc", "jwt"],
    "ssl/tls": ["https", "certificates"],
    "penetration testing": ["security testing", "ethical hacking"],
    "devsecops": ["security automation"],

    # Tools
    "git": ["github", "gitlab", "bitbucket", "version control"],
    "jira": ["project management", "agile tools"],
    "agile": ["scrum", "kanban", "sprint planning"],
    "postman": ["api testing tools"],
    "figma": ["ui design"],
    "datadog": ["observability", "apm"],
}

# Reverse lookup: alias -> canonical skill name
ALIAS_TO_CANONICAL = {}
for canonical, aliases in SKILL_ALIASES.items():
    ALIAS_TO_CANONICAL[canonical.lower()] = canonical
    for alias in aliases:
        ALIAS_TO_CANONICAL[alias.lower()] = canonical

# Skill importance weights for ATS scoring
SKILL_WEIGHTS = {
    # Critical hard skills (weight 3)
    "python": 3, "javascript": 3, "typescript": 3, "java": 3, "golang": 3,
    "react": 3, "node.js": 3, "aws": 3, "kubernetes": 3, "docker": 3,
    "sql": 3, "postgresql": 3, "system design": 3, "distributed systems": 3,
    "machine learning": 3, "tensorflow": 3, "pytorch": 3, "spark": 3,
    "c++": 3, "rust": 3, "spring boot": 3, "fastapi": 3, "django": 3,
    # Important skills (weight 2)
    "redis": 2, "kafka": 2, "elasticsearch": 2, "mongodb": 2, "gcp": 2,
    "azure": 2, "terraform": 2, "ci/cd": 2, "graphql": 2, "microservices": 2,
    "rest api": 2, "linux": 2, "git": 2, "vue": 2, "angular": 2, "next.js": 2,
    # Nice-to-have (weight 1)
    "agile": 1, "jira": 1, "postman": 1, "figma": 1, "html": 1, "css": 1,
}

# Full skill list for heuristic extraction
ALL_SKILLS = list(SKILL_ALIASES.keys()) + [
    # Additional skills not in alias map
    "SQL", "NoSQL", "Serverless", "WebRTC", "gRPC", "Protocol Buffers",
    "Service Mesh", "Istio", "HashiCorp Vault", "Consul", "Envoy",
    "OpenTelemetry", "Jaeger", "Zipkin", "ELK Stack", "Splunk",
    "RabbitMQ", "NATS", "ZooKeeper", "Flink", "Hbase", "Druid",
    "dbt", "Looker", "Tableau", "Power BI", "Metabase",
    "React Native", "Flutter", "Ionic", "Expo",
    "FastAPI", "Tornado", "Sanic", "aiohttp",
    "PostgreSQL", "TimescaleDB", "InfluxDB", "VectorDB", "Pinecone", "Weaviate",
    "OpenAI", "LangChain", "LlamaIndex", "Hugging Face",
    "Nginx", "HAProxy", "Caddy", "Traefik",
    "AWS Lambda", "AWS ECS", "AWS EKS", "AWS RDS", "AWS DynamoDB",
    "GKE", "Cloud Run", "Cloud Functions",
    "Azure AKS", "Azure Functions", "Cosmos DB",
]

def normalize_skill(skill_text):
    """Normalizes a skill string to its canonical form using the alias map."""
    if not skill_text:
        return ""
    cleaned = skill_text.strip().lower()
    # Direct lookup
    if cleaned in ALIAS_TO_CANONICAL:
        return ALIAS_TO_CANONICAL[cleaned]
    # Partial match: check if any alias is contained in the text
    for alias, canonical in ALIAS_TO_CANONICAL.items():
        if len(alias) >= 3 and (alias in cleaned or cleaned in alias):
            return canonical
    return skill_text.strip()

def get_skill_weight(skill_name):
    """Returns the ATS weight for a given skill (1-3)."""
    canonical = normalize_skill(skill_name).lower()
    return SKILL_WEIGHTS.get(canonical, 1)
