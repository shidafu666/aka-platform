FROM node:18-slim

# 设置工作目录
WORKDIR /app

# 复制 package.json 和 package-lock.json
COPY package*.json ./

# 安装依赖
RUN npm install --production

# 复制源代码
COPY src/ ./src
COPY .env.example ./.env.example

# 暴露端口
EXPOSE 3000

# 启动命令
CMD ["node", "src/index.js"]
